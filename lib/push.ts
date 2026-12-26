import "server-only";
import { createCipheriv, createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign, type JsonWebKey } from "node:crypto";
import { all, db, get } from "./db";

/*
 * 폰 알림(웹 푸시): 글자리를 닫아 두어도 알림이 폰·컴퓨터에 뜬다.
 * - 서버 열쇠(VAPID)는 처음 쓸 때 만들어 DB에 둔다.
 * - 알림 글은 받는 기기만 풀 수 있게 잠가서 보낸다 (RFC 8291). 가운데서 전해 주는 구글·애플·모질라 서버는 글을 못 읽는다.
 * - 받는 기기는 로그인 하나에 묶인다. 로그아웃하면(로그인이 지워지면) 그 기기로는 더 보내지 않는다.
 */

type Sub = { endpoint: string; p256dh: string; auth: string };
type Keys = { pub: string; jwk: JsonWebKey };

function keys(): Keys {
  const row = get<{ value: string }>("SELECT value FROM app_keys WHERE name = 'vapid'");
  if (row) return JSON.parse(row.value);
  const jwk = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ format: "jwk" });
  const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, "base64url"), Buffer.from(jwk.y!, "base64url")]).toString("base64url");
  db.prepare("INSERT OR IGNORE INTO app_keys (name, value) VALUES ('vapid', ?)").run(JSON.stringify({ pub, jwk }));
  return JSON.parse(get<{ value: string }>("SELECT value FROM app_keys WHERE name = 'vapid'")!.value);
}

/** 브라우저가 구독할 때 쓰는 서버 공개 열쇠 */
export const pushKey = () => keys().pub;

/** 알림을 전해 주는 곳만 받는다 (아무 주소로나 서버가 요청을 보내지 않게) */
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.push\.apple\.com|[\w-]+\.notify\.windows\.com)$/;
function okEndpoint(url: string) {
  try {
    const u = new URL(url);
    if (process.env.PUSH_TEST_ORIGIN && u.origin === process.env.PUSH_TEST_ORIGIN) return true; // 시험용
    return u.protocol === "https:" && !u.port && HOSTS.test(u.hostname);
  } catch {
    return false;
  }
}

const b64 = (s: unknown, len: number) => (typeof s === "string" && /^[\w-]+=*$/.test(s) && Buffer.from(s, "base64url").length === len ? s : null);

/** 이 기기를 받는 곳으로 적는다. 같은 기기를 다른 사람이 켜면 그 사람 것이 된다. 한 사람이 기기 10개까지 */
export function savePush(userId: number, session: string, sub: unknown): boolean {
  const s = sub as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = typeof s?.endpoint === "string" && s.endpoint.length < 1000 && okEndpoint(s.endpoint) ? s.endpoint : null;
  const p256dh = b64(s?.keys?.p256dh, 65);
  const auth = b64(s?.keys?.auth, 16);
  if (!endpoint || !p256dh || !auth) return false;
  db.prepare(
    `INSERT INTO push_subs (endpoint, user_id, session, p256dh, auth) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, session = excluded.session, p256dh = excluded.p256dh, auth = excluded.auth, created_at = datetime('now')`,
  ).run(endpoint, userId, session, p256dh, auth);
  db.prepare(
    "DELETE FROM push_subs WHERE user_id = ? AND endpoint NOT IN (SELECT endpoint FROM push_subs WHERE user_id = ? ORDER BY created_at DESC LIMIT 10)",
  ).run(userId, userId);
  return true;
}

export const dropPush = (userId: number, endpoint: string) => db.prepare("DELETE FROM push_subs WHERE user_id = ? AND endpoint = ?").run(userId, endpoint);
export const hasPush = (userId: number, endpoint: string) => !!get("SELECT 1 FROM push_subs WHERE user_id = ? AND endpoint = ?", userId, endpoint);

/** 알림을 전해 주는 곳에 "글자리 서버가 보냈다"는 증명 (RFC 8292). 12시간 쓴다 */
const proofs = new Map<string, { t: string; end: number }>();
function proof(aud: string) {
  const hit = proofs.get(aud);
  if (hit && hit.end > Date.now() + 600_000) return hit.t;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const sub = process.env.BIZ_EMAIL ? `mailto:${process.env.BIZ_EMAIL}` : process.env.RENDER_EXTERNAL_URL || "https://ai42-workspace.onrender.com";
  const body = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud, exp, sub })}`;
  const key = createPrivateKey({ key: keys().jwk, format: "jwk" });
  const t = `${body}.${sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
  proofs.set(aud, { t, end: exp * 1000 });
  return t;
}

/** 받는 기기만 풀 수 있게 잠근다 (RFC 8291, aes128gcm) */
function seal(text: string, s: Sub) {
  const ua = Buffer.from(s.p256dh, "base64url");
  const ecdh = createECDH("prime256v1");
  const as = ecdh.generateKeys();
  const info = (label: string, ...more: Buffer[]) => Buffer.concat([Buffer.from(label + "\0"), ...more]);
  const ikm = Buffer.from(hkdfSync("sha256", ecdh.computeSecret(ua), Buffer.from(s.auth, "base64url"), info("WebPush: info", ua, as), 32));
  const salt = randomBytes(16);
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, info("Content-Encoding: aes128gcm"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, info("Content-Encoding: nonce"), 12));
  const c = createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([c.update(Buffer.from(text + "\x02")), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21);
  salt.copy(head);
  head.writeUInt32BE(4096, 16);
  head[20] = as.length;
  return Buffer.concat([head, as, body]);
}

async function send(s: Sub, text: string, ttl: number) {
  try {
    const res = await fetch(s.endpoint, {
      method: "POST",
      headers: {
        TTL: String(ttl),
        Urgency: "normal",
        "Content-Type": "application/octet-stream",
        "Content-Encoding": "aes128gcm",
        Authorization: `vapid t=${proof(new URL(s.endpoint).origin)}, k=${keys().pub}`,
      },
      body: seal(text, s),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    // 404, 410: 그 기기가 알림을 껐거나 앱을 지웠다
    if (res.status === 404 || res.status === 410) db.prepare("DELETE FROM push_subs WHERE endpoint = ?").run(s.endpoint);
    else if (!res.ok) console.error("[폰 알림] 보내지 못함", res.status, new URL(s.endpoint).host);
  } catch (e) {
    console.error("[폰 알림] 보내지 못함", (e as Error).message);
  }
}

export type PushMsg = { title: string; body: string; url: string; tag?: string };

/** 그 사람의 기기들로 보낸다. 끝나기를 기다리지 않는다. 하루 안에 못 받으면 버린다 */
export function pushTo(userId: number, msg: PushMsg, ttl = 86400) {
  const subs = all<Sub>("SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id = ?", userId);
  return Promise.all(subs.map((s) => send(s, JSON.stringify(msg), ttl)));
}

/** 알림을 켠 사람들 (마감 알림을 미리 만들어 보낼 사람) */
export const pushUsers = () => all<{ user_id: number }>("SELECT DISTINCT user_id FROM push_subs").map((r) => r.user_id);
