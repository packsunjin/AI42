/*
 * 파이어베이스(Firestore)에 저장하기.
 * 무료 서버는 꺼졌다 켜지면 디스크가 비워진다. 그래서
 *  - 서버가 켜질 때 Firestore 에 둔 DB 를 내려받아 이어서 쓰고 (instrumentation.ts 가 부른다)
 *  - 바뀐 것이 있으면 20초마다, 그리고 가입이나 결제처럼 중요한 일 직후와 서버가 꺼질 때 통째로 올린다
 *  - 올린 파일은 조각으로 나눠 올리고, 필요할 때 내려받는다
 * FIREBASE_SERVICE_ACCOUNT(서비스 계정 키 JSON)가 없으면 아무 일도 하지 않는다.
 *
 * ai42/current 문서가 "어느 칸에 저장된 것이 최신인지"를 가리킨다. 칸 세 개를 돌려 쓰고 마지막에 이 문서를 바꾸므로,
 * 올리다가 끊겨도 앞에 저장한 것이 깨지지 않는다. 새 서버가 이 문서를 가져가면 옛 서버는 더 올리지 못한다.
 */
import { createHash, createSign, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import type { DatabaseSync } from "node:sqlite";

const CHUNK = 900_000; // Firestore 문서 하나는 1MiB 까지
const EVERY = 20_000;
const SLOTS = 3;

type Account = { project_id: string; client_email: string; private_key: string };
type Fields = Record<string, { stringValue?: string; integerValue?: string; bytesValue?: string }>;
type Doc = { fields: Fields; updateTime: string };
type State = { account: Account; token: string; tokenEnd: number; rev: string; slot: number; changes: number; lost: boolean; saving: Promise<void> | null; savedAt: number };

const g = globalThis as unknown as { __db?: DatabaseSync; __cloud?: State };

export const cloudOn = () => !!g.__cloud;

function account(): Account | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;
  try {
    const a = JSON.parse(raw[0] === "{" ? raw : Buffer.from(raw, "base64").toString()) as Account;
    if (a.project_id && a.client_email && a.private_key) return { ...a, private_key: a.private_key.replace(/\\n/g, "\n") };
  } catch {}
  throw new Error("FIREBASE_SERVICE_ACCOUNT 를 읽을 수 없어요. 서비스 계정 키 JSON 파일의 내용을 통째로 넣어 주세요.");
}

const emulator = process.env.FIRESTORE_EMULATOR_HOST;

async function token(s: State): Promise<string> {
  if (emulator) return "owner";
  if (s.token && Date.now() < s.tokenEnd) return s.token;
  const now = Math.floor(Date.now() / 1000);
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const body = `${part({ alg: "RS256", typ: "JWT" })}.${part({
    iss: s.account.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const jwt = `${body}.${createSign("RSA-SHA256").update(body).sign(s.account.private_key, "base64url")}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`파이어베이스 로그인 실패 (${res.status})`);
  const d = (await res.json()) as { access_token: string; expires_in: number };
  s.token = d.access_token;
  s.tokenEnd = Date.now() + (d.expires_in - 300) * 1000;
  return s.token;
}

class Conflict extends Error {}

const root = (s: State) => `projects/${s.account.project_id}/databases/(default)/documents`;

/** 문서 하나를 읽고 쓰고 지운다. 잠깐 끊긴 것이면 다시 해 본다 */
async function call(s: State, method: "GET" | "PATCH" | "DELETE" | "POST", doc: string, body?: object): Promise<unknown> {
  const base = emulator ? `http://${emulator}` : "https://firestore.googleapis.com";
  const url = `${base}/v1/${root(s)}${doc}`;
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${await token(s)}`, "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok) return await res.json();
      const err = ((await res.json().catch(() => ({}))) as { error?: { status?: string; message?: string } }).error;
      if (err?.status === "FAILED_PRECONDITION" || err?.status === "ALREADY_EXISTS" || res.status === 409) throw new Conflict(err?.message);
      // 데이터베이스를 아직 안 만들었을 때도 404 라서, 문서가 없는 것과 구별한다
      if (res.status === 404 && method === "GET" && !/does not exist for project/i.test(err?.message ?? "")) return null;
      const e = new Error(`Firestore ${res.status}: ${err?.message ?? ""}`);
      if (res.status !== 429 && res.status < 500) throw Object.assign(e, { fatal: true });
      throw e;
    } catch (e) {
      if (e instanceof Conflict || (e as { fatal?: boolean }).fatal || i >= 3) throw e;
      await new Promise((ok) => setTimeout(ok, 500 * 2 ** i));
    }
  }
}

const str = (stringValue: string) => ({ stringValue });
const pieces = (b: Buffer) => Array.from({ length: Math.ceil(b.length / CHUNK) }, (_, i) => b.subarray(i * CHUNK, (i + 1) * CHUNK));
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

const getDoc = (s: State, name: string) => call(s, "GET", `/${name}`) as Promise<Doc | null>;
const putBytes = (s: State, name: string, b: Buffer) => call(s, "PATCH", `/${name}`, { fields: { b: { bytesValue: b.toString("base64") } } });

/** ai42/current 를 바꾼다. 내가 마지막으로 본 뒤로 누가 바꿨으면 Conflict */
async function point(s: State, fields: Fields, rev: string): Promise<string> {
  const r = (await call(s, "POST", ":commit", {
    writes: [{ update: { name: `${root(s)}/ai42/current`, fields }, currentDocument: rev ? { updateTime: rev } : { exists: false } }],
  })) as { writeResults: { updateTime?: string }[]; commitTime: string };
  return r.writeResults[0].updateTime ?? r.commitTime;
}

async function getBytes(s: State, name: string): Promise<Buffer | null> {
  const d = await getDoc(s, name);
  return d ? Buffer.from(d.fields.b?.bytesValue ?? "", "base64") : null;
}

/** 서버가 켜질 때 한 번. 실패하면 던진다 (빈 DB 로 시작해서 저장해 둔 것을 덮어쓰면 안 되니까) */
export async function startCloud(dataDir: string) {
  const a = account();
  if (!a) {
    if (process.env.RENDER && !process.env.DATA_DIR) console.warn("[저장] 디스크도 파이어베이스도 없어요. 서버가 꺼지면 계정과 글이 모두 지워져요.");
    return;
  }
  const s: State = { account: a, token: "", tokenEnd: 0, rev: "", slot: 0, changes: 0, lost: false, saving: null, savedAt: 0 };
  const file = path.join(dataDir, "app.db");
  for (let i = 0; ; i++) {
    const cur = await getDoc(s, "ai42/current");
    if (cur) {
      const slot = Number(cur.fields.slot.integerValue);
      const parts: Buffer[] = [];
      for (let n = 0; n < Number(cur.fields.chunks.integerValue); n++) {
        const b = await getBytes(s, `ai42db/${slot}-${n}`);
        if (!b) throw new Error("파이어베이스에 저장한 DB 조각이 빠져 있어요.");
        parts.push(b);
      }
      const zip = Buffer.concat(parts);
      const ok = sha(zip) === cur.fields.sha.stringValue;
      if (ok) {
        fs.mkdirSync(dataDir, { recursive: true });
        for (const x of ["-wal", "-shm"]) fs.rmSync(file + x, { force: true });
        fs.writeFileSync(file, gunzipSync(zip));
        s.slot = slot;
      } else if (i >= 5) throw new Error("파이어베이스에 저장한 DB 가 깨져 있어요.");
      else {
        await new Promise((r) => setTimeout(r, 1000)); // 읽는 사이에 옛 서버가 새로 올렸다
        continue;
      }
    }
    if (!cur) {
      s.changes = -1; // 처음 쓰는 것: 바뀐 게 없어도 한 번 올려서 저장이 되는지 확인한다
      break;
    }
    try {
      // 내가 가져간다. 옛 서버가 그 사이에 저장했으면 다시 읽는다
      s.rev = await point(s, { ...cur.fields, owner: str(randomUUID()) }, cur.updateTime);
      break;
    } catch (e) {
      if (!(e instanceof Conflict) || i >= 5) throw e;
    }
  }
  g.__cloud = s;
  console.log(`[저장] 파이어베이스 ${s.rev ? "에서 DB 를 불러왔어요" : "에 처음 연결했어요"}`);
  setInterval(() => void saveNow(), EVERY).unref();
  // 서버가 꺼지기 전에 마지막으로 저장한다 (Next 의 종료 처리보다 먼저 끝나야 해서 대신 맡는다)
  for (const sig of ["SIGTERM", "SIGINT"] as const) {
    process.removeAllListeners(sig);
    process.once(sig, () => void saveNow().finally(() => process.exit(0)));
  }
}

async function upload(s: State, db: DatabaseSync, changes: number) {
  const tmp = path.join(process.env.TMPDIR || "/tmp", `ai42-${randomUUID()}.db`);
  let zip: Buffer;
  try {
    db.exec(`VACUUM INTO '${tmp}'`);
    zip = gzipSync(fs.readFileSync(tmp));
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  const slot = (s.slot + 1) % SLOTS;
  const list = pieces(zip);
  for (let i = 0; i < list.length; i++) await putBytes(s, `ai42db/${slot}-${i}`, list[i]);
  s.rev = await point(
    s,
    { slot: { integerValue: String(slot) }, chunks: { integerValue: String(list.length) }, sha: str(sha(zip)), savedAt: str(new Date().toISOString()) },
    s.rev,
  );
  s.slot = slot;
  s.changes = changes;
  if (!s.savedAt) console.log(`[저장] 파이어베이스에 저장했어요 (${Math.ceil(zip.length / 1024)}KB)`);
  s.savedAt = Date.now();
}

/** 바뀐 것이 있으면 지금 올린다. 실패해도 던지지 않고 다음 차례에 다시 한다 */
export async function saveNow(): Promise<void> {
  const s = g.__cloud;
  const db = g.__db;
  if (!s || !db || s.lost) return;
  if (s.saving) await s.saving; // 앞의 저장이 끝난 뒤, 그 사이에 바뀐 것까지
  if (s.saving) return s.saving;
  const changes = (db.prepare("SELECT total_changes() AS n").get() as { n: number }).n;
  if (changes === s.changes) return;
  s.saving = upload(s, db, changes)
    .catch((e) => {
      if (e instanceof Conflict) {
        s.lost = true;
        console.log("[저장] 새 서버가 이어받아서 이 서버는 더 저장하지 않아요");
      } else console.error("[저장] 파이어베이스에 저장하지 못했어요. 곧 다시 해요:", (e as Error).message);
    })
    .finally(() => {
      s.saving = null;
    });
  return s.saving;
}

/* ---- 올린 파일 ---- */
export async function putFile(name: string, data: Buffer) {
  const s = g.__cloud;
  if (!s) return;
  const list = pieces(data);
  for (let i = 0; i < list.length; i++) await putBytes(s, `ai42files/${name}-${i}`, list[i]);
}

export async function getFileBytes(name: string, size: number): Promise<Buffer | null> {
  const s = g.__cloud;
  if (!s) return null;
  const parts: Buffer[] = [];
  for (let i = 0; i < Math.ceil(size / CHUNK); i++) {
    const b = await getBytes(s, `ai42files/${name}-${i}`);
    if (!b) return null;
    parts.push(b);
  }
  return Buffer.concat(parts);
}

export async function dropFile(name: string, size: number) {
  const s = g.__cloud;
  if (!s) return;
  for (let i = 0; i < Math.ceil(size / CHUNK); i++) await call(s, "DELETE", `/ai42files/${name}-${i}`);
}
