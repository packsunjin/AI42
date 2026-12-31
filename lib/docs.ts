import "server-only";
import * as Y from "yjs";
import { all, db, get } from "./db";
import { fineEdits } from "./draft";
import { fromBack, type Edit } from "./gaps";
import { diff } from "./textDiff";

export type DocRow = {
  id: number;
  team_id: number;
  title: string;
  creator_id: number;
  kind: string;
  due: string | null; // 내는 날
  rubric: string; // 붙여 넣은 채점 기준표
  guide: string; // 받은 양식의 칸마다 안내 (JSON, lib/formFit.ts)
  created_at: string;
  updated_at: string;
};

export type Comment = {
  id: number;
  user_id: number;
  user_name: string;
  quote: string;
  body: string;
  resolved: number;
  via_ai: number;
  teacher: number;
  created_at: string;
};

export function getDoc(docId: number): DocRow | undefined {
  return get<DocRow>(
    "SELECT id, team_id, title, creator_id, kind, due, rubric, guide, created_at, updated_at FROM docs WHERE id = ? AND deleted_at IS NULL",
    docId,
  );
}

export function listDocs(teamId: number) {
  return all<DocRow & { creator_name: string }>(
    `SELECT d.id, d.team_id, d.title, d.creator_id, d.kind, d.due, d.rubric, d.guide, d.created_at, d.updated_at, u.name AS creator_name
     FROM docs d JOIN users u ON u.id = d.creator_id WHERE d.team_id = ? AND d.deleted_at IS NULL ORDER BY d.updated_at DESC`,
    teamId,
  );
}

export function listComments(docId: number): Comment[] {
  return all<Comment>(
    `SELECT c.id, c.user_id, u.name AS user_name, c.quote, c.body, c.resolved, c.via_ai, c.created_at,
            EXISTS(SELECT 1 FROM docs d JOIN team_members m ON m.team_id = d.team_id
                   WHERE d.id = c.doc_id AND m.user_id = c.user_id AND m.role = 'teacher') AS teacher
     FROM comments c JOIN users u ON u.id = c.user_id WHERE c.doc_id = ? ORDER BY c.id`,
    docId,
  );
}

// 문서마다 Y.Doc 하나를 메모리에 두고, 바뀔 때마다 DB에 통째로 저장한다.
const g = globalThis as unknown as { __ydocs?: Map<number, Y.Doc> };
const cache = g.__ydocs ?? (g.__ydocs = new Map());

function load(docId: number): Y.Doc {
  let doc = cache.get(docId);
  if (!doc) {
    doc = new Y.Doc();
    const row = get<{ state: Uint8Array | null }>("SELECT state FROM docs WHERE id = ?", docId);
    if (row?.state) Y.applyUpdate(doc, row.state);
    cache.set(docId, doc);
  }
  return doc;
}

/** 새 문서에 양식 글을 넣는다. 양식은 누구의 기여로도 세지 않는다. */
export function initDoc(docId: number, text: string) {
  if (!text) return;
  const doc = load(docId);
  doc.getText("body").insert(0, text);
  db.prepare("UPDATE docs SET state = ? WHERE id = ?").run(Y.encodeStateAsUpdate(doc), docId);
}

export const docState = (docId: number) => Y.encodeStateAsUpdate(load(docId));
export const docText = (docId: number) => load(docId).getText("body").toString();

/** 글만 읽기 (찾기처럼 여러 문서를 훑을 때). 열려 있지 않은 문서는 메모리에 남기지 않는다 */
export function peekText(docId: number): string {
  const open = cache.get(docId);
  if (open) return open.getText("body").toString();
  const row = get<{ state: Uint8Array | null }>("SELECT state FROM docs WHERE id = ?", docId);
  if (!row?.state) return "";
  const doc = new Y.Doc();
  Y.applyUpdate(doc, row.state);
  const text = doc.getText("body").toString();
  doc.destroy();
  return text;
}

const store = (docId: number, doc: Y.Doc) =>
  db.prepare("UPDATE docs SET state = ?, updated_at = datetime('now') WHERE id = ?").run(Y.encodeStateAsUpdate(doc), docId);

/** 넣은/지운 글자 수를 그 사람(또는 그 사람의 AI) 몫으로 기록한다. */
function record(docId: number, doc: Y.Doc, userId: number, inserted: number, deleted: number, viaAi: boolean) {
  if (!inserted && !deleted) return;
  db.prepare("INSERT INTO doc_edits (doc_id, user_id, inserted, deleted, via_ai) VALUES (?, ?, ?, ?, ?)").run(docId, userId, inserted, deleted, viaAi ? 1 : 0);
  autoVersion(docId, doc, userId);
}

/* ---------- 버전 기록 ---------- */

export type Version = { id: number; user_id: number | null; user_name: string | null; label: string; created_at: string; chars: number };

/** 마지막 기록이 10분 넘었으면 지금 글을 남긴다 */
function autoVersion(docId: number, doc: Y.Doc, userId: number) {
  const last = get<{ ok: number }>(
    "SELECT created_at > datetime('now', '-10 minutes') ok FROM doc_versions WHERE doc_id = ? ORDER BY id DESC LIMIT 1",
    docId,
  );
  if (!last?.ok) saveVersion(docId, userId, "", doc.getText("body").toString());
}

/** 남긴 버전의 번호를 돌려준다 */
export function saveVersion(docId: number, userId: number | null, label: string, text = docText(docId)): number {
  return Number(db.prepare("INSERT INTO doc_versions (doc_id, user_id, text, label) VALUES (?, ?, ?, ?)").run(docId, userId, text, label.slice(0, 40)).lastInsertRowid);
}

export const listVersions = (docId: number) =>
  all<Version>(
    `SELECT v.id, v.user_id, u.name user_name, v.label, v.created_at, length(v.text) chars
     FROM doc_versions v LEFT JOIN users u ON u.id = v.user_id WHERE v.doc_id = ? ORDER BY v.id DESC LIMIT 200`,
    docId,
  );

export const versionText = (docId: number, id: number) =>
  get<{ text: string }>("SELECT text FROM doc_versions WHERE doc_id = ? AND id = ?", docId, id)?.text ?? null;

/**
 * 예전 버전으로 되돌린다. 되돌리기 전 글을 먼저 남겨서 다시 되돌릴 수 있게 한다.
 * 되돌린 글자는 누구의 기여로도 세지 않는다 (남이 쓴 글을 내 것으로 만들 수 없게).
 */
export function restoreVersion(docId: number, userId: number, id: number): Uint8Array | null {
  const target = versionText(docId, id);
  if (target === null) return null;
  const cur = docText(docId);
  saveVersion(docId, userId, "되돌리기 전", cur);
  return change(docId, fineEdits(cur, [[0, cur.length, target]])).update;
}

/** 서버에서 글을 고친다. 누가 쓴 글도 아닌 것으로 남는다. more: 같은 때 같이 바꿀 것 */
function change(docId: number, edits: Edit[], more?: (doc: Y.Doc) => void) {
  const doc = load(docId);
  const text = doc.getText("body");
  const before = Y.encodeStateVector(doc);
  doc.transact(() => {
    for (const [a, b, next] of fromBack(edits)) {
      if (b > a) text.delete(a, b - a);
      if (next) text.insert(a, next);
    }
    more?.(doc);
  });
  store(docId, doc);
  const sum = (f: (e: Edit) => number) => edits.reduce((n, e) => n + f(e), 0);
  return { update: Y.encodeStateAsUpdate(doc, before), inserted: sum((e) => e[2].length), deleted: sum((e) => e[1] - e[0]) };
}

/* ---------- 다른 AI에게 받은 글 (lib/draft.ts) ---------- */

export type AiDraft = { id: number; user_id: number; name: string; via: string; job: string; request: string; chars: number; places: string; added: string; day: string };

/** 넣은 글 (되돌린 것은 빼고) */
export const draftsOf = (docId: number) =>
  all<AiDraft>(
    `SELECT a.id, a.user_id, u.name, a.via, a.job, a.request, a.chars, a.places, a.added, date(a.created_at, '+9 hours') AS day
     FROM ai_drafts a JOIN users u ON u.id = a.user_id WHERE a.doc_id = ? AND a.undone = 0 ORDER BY a.id`,
    docId,
  );

/**
 * 받은 글을 넣는다. 붙여 넣은 사람이 쓴 글이 아니라 AI가 쓴 글로 센다.
 * added 는 학생에게 진짜인지 물을 것들이다. 문서와 같이 저장돼서 모둠원 모두에게 보인다.
 * pasted: 글에 그냥 붙여 넣었다가 빼고 다시 넣는 글자 수. 그 사람이 쓰고 지운 것으로 세었던 것을 뺀다.
 */
export function putDraft(docId: number, userId: number, edits: Edit[], d: { via: string; job: string; request: string; places: string[]; added: string[]; pasted?: number }) {
  const version = saveVersion(docId, userId, `${d.via} 글 넣기 전`);
  const r = change(docId, fineEdits(docText(docId), edits), (doc) => d.added.forEach((a) => doc.getMap("added").set(a, 1)));
  if (d.pasted) record(docId, load(docId), userId, -d.pasted, -d.pasted, false);
  record(docId, load(docId), userId, r.inserted, r.deleted, true);
  const { lastInsertRowid } = db
    .prepare("INSERT INTO ai_drafts (doc_id, user_id, via, job, request, chars, cut, places, added, version_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(docId, userId, d.via, d.job, d.request, r.inserted, r.deleted, JSON.stringify(d.places), JSON.stringify(d.added), version);
  return { id: Number(lastInsertRowid), update: r.update };
}

/** 넣기 전으로 되돌린다. 넣은 뒤에 고친 것도 같이 돌아간다 */
export function undoDraft(docId: number, userId: number, id: number): Uint8Array | null {
  const row = get<{ version_id: number; chars: number; cut: number; added: string }>("SELECT version_id, chars, cut, added FROM ai_drafts WHERE id = ? AND doc_id = ? AND undone = 0", id, docId);
  const target = row && versionText(docId, row.version_id);
  if (!row || target == null) return null;
  const cur = docText(docId);
  saveVersion(docId, userId, "되돌리기 전", cur);
  const r = change(docId, fineEdits(cur, [[0, cur.length, target]]), (doc) => (JSON.parse(row.added) as string[]).forEach((a) => doc.getMap("added").delete(a)));
  record(docId, load(docId), userId, -row.chars, -row.cut, true);
  db.prepare("UPDATE ai_drafts SET undone = 1 WHERE id = ?").run(id);
  return r.update;
}

/** 받은 글에서 물어볼 것, 모둠이 "이대로 두기"나 "맞아요" 한 것 (who: 누가 했는지) */
export function docMarks(docId: number) {
  const doc = load(docId);
  const who = new Map(doc.getMap<number>("gaps").entries());
  return { added: [...doc.getMap("added").keys()], kept: new Set(who.keys()), who };
}

/** 문서를 지운다. 목록과 화면에서만 사라지고, 기여도 기록은 남는다. */
export function removeDoc(docId: number) {
  db.prepare("UPDATE docs SET deleted_at = datetime('now'), share_token = NULL WHERE id = ?").run(docId);
}

/**
 * 한 사람이 보낸 편집(Yjs 업데이트)을 문서에 적용하고, 넣은/지운 글자 수를 그 사람 몫으로 기록한다.
 * 이미 적용된 업데이트를 다시 보내면 변화가 없으므로 두 번 세지 않는다.
 *
 * mine: 서버가 잃은 글을 어느 모둠원의 기기에서 되살릴 때만 온다. 보낸 글 가운데 그 사람이 쓴 편집기 번호들이고,
 * 나머지는 다른 사람 글이라서 보낸 사람 몫으로 세지 않는다.
 */
export function applyEdit(docId: number, userId: number, update: Uint8Array, mine?: number[]) {
  const doc = load(docId);
  const text = doc.getText("body");
  const added = new Map<number, number>(); // 편집기 번호 → 넣은 글자
  let deleted = 0;
  const count = (e: Y.YTextEvent, tx: Y.Transaction) => {
    if (!mine) for (const d of e.delta) deleted += d.delete ?? 0;
    for (const [client, end] of tx.afterState) {
      const from = tx.beforeState.get(client) ?? 0;
      if (end <= from) continue;
      const items = doc.store.clients.get(client)!;
      for (let i = items.length - 1; i >= 0 && items[i].id.clock + items[i].length > from; i--) {
        const x = items[i];
        if (x instanceof Y.Item && !x.deleted && x.parent === text && x.content instanceof Y.ContentString)
          added.set(client, (added.get(client) ?? 0) + Math.min(x.length, x.id.clock + x.length - from));
      }
    }
  };
  text.observe(count);
  try {
    const clients = new Set(mine ?? Y.decodeUpdate(update).structs.map((s) => s.id.client));
    const mark = db.prepare("INSERT OR IGNORE INTO doc_clients (doc_id, client, user_id) VALUES (?, ?, ?)");
    for (const c of clients) mark.run(docId, c, userId);
    Y.applyUpdate(doc, update);
  } finally {
    text.unobserve(count);
  }
  store(docId, doc);
  const inserted = new Map<number, number>();
  for (const [client, n] of added) {
    const who = get<{ user_id: number }>("SELECT user_id FROM doc_clients WHERE doc_id = ? AND client = ?", docId, client)?.user_id;
    if (who) inserted.set(who, (inserted.get(who) ?? 0) + n);
  }
  if (deleted && !inserted.has(userId)) inserted.set(userId, 0);
  for (const [who, n] of inserted) record(docId, doc, who, n, who === userId ? deleted : 0, false);
}

/** find 가 문서 어디에 있는지. 없거나 여러 군데면 에러 문장을 돌려준다. find 가 비어 있으면 문서 끝. */
export function locate(current: string, find: string): number | string {
  if (find === "") return current.length;
  const i = current.indexOf(find);
  if (i < 0) return "바꿀 글이 문서에 없어요. (문서가 그새 바뀌었을 수 있어요)";
  if (current.indexOf(find, i + 1) >= 0) return "바꿀 글이 문서에 여러 번 나와요. 더 길게 잡아 주세요.";
  return i;
}

/**
 * 서버에서 직접 "find 를 replace 로" 바꾼다 (수락된 AI 제안).
 * 성공하면 다른 사람들에게 보낼 Yjs 업데이트를, 실패하면 에러 문장을 돌려준다.
 */
export function applyReplace(
  docId: number,
  userId: number,
  viaAi: boolean,
  find: string,
  replace: string,
): Uint8Array | string {
  const doc = load(docId);
  const text = doc.getText("body");
  const at = locate(text.toString(), find);
  if (typeof at === "string") return at;
  // 바뀌지 않는 앞뒤 글자는 건드리지 않는다 (글자 수를 정확히 세려고)
  const [off, del, ins] = diff(find, replace);
  const before = Y.encodeStateVector(doc);
  // 사람이 직접 고친 글(문장 다듬기)은 그 사람 글로 남도록 새 편집기 번호로 넣고 doc_clients 에 적는다.
  // 수락된 AI 제안(viaAi)은 예전처럼 서버 번호 그대로 → 누구의 글로도 세지 않는다.
  const serverClient = doc.clientID;
  if (!viaAi && ins) {
    let c = 0;
    while (!c || doc.store.clients.has(c)) c = Math.floor(Math.random() * 0x7fffffff) + 1;
    db.prepare("INSERT OR IGNORE INTO doc_clients (doc_id, client, user_id) VALUES (?, ?, ?)").run(docId, c, userId);
    doc.clientID = c;
  }
  try {
    doc.transact(() => {
      if (del) text.delete(at + off, del);
      if (ins) text.insert(at + off, ins);
    });
  } finally {
    doc.clientID = serverClient;
  }
  store(docId, doc);
  record(docId, doc, userId, ins.length, del, viaAi);
  return Y.encodeStateAsUpdate(doc, before);
}

/**
 * 지금 문서 글을 "누가 쓴 조각"들로 나눈다. 양식 글이나 수락된 AI 제안처럼 서버가 넣은 글은 user_id 가 null.
 */
export function authorship(docId: number): { text: string; userId: number | null }[] {
  const owner = new Map(
    all<{ client: number; user_id: number }>("SELECT client, user_id FROM doc_clients WHERE doc_id = ?", docId).map(
      (r) => [Number(r.client), r.user_id],
    ),
  );
  const runs: { text: string; userId: number | null }[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let item: any = (load(docId).getText("body") as any)._start;
  while (item) {
    if (!item.deleted && typeof item.content?.str === "string") { // instanceof 는 Yjs 가 두 벌 실리면 틀린다
      const userId = owner.get(item.id.client) ?? null;
      const last = runs[runs.length - 1];
      if (last && last.userId === userId) last.text += item.content.str;
      else runs.push({ text: item.content.str, userId });
    }
    item = item.right;
  }
  return runs;
}
