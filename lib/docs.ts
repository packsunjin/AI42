import "server-only";
import * as Y from "yjs";
import { all, db, get } from "./db";
import { diff } from "./textDiff";

export type DocRow = {
  id: number;
  team_id: number;
  title: string;
  creator_id: number;
  kind: string;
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
  created_at: string;
};

export function getDoc(docId: number): DocRow | undefined {
  return get<DocRow>(
    "SELECT id, team_id, title, creator_id, kind, created_at, updated_at FROM docs WHERE id = ?",
    docId,
  );
}

export function listDocs(teamId: number) {
  return all<DocRow & { creator_name: string }>(
    `SELECT d.id, d.team_id, d.title, d.creator_id, d.kind, d.created_at, d.updated_at, u.name AS creator_name
     FROM docs d JOIN users u ON u.id = d.creator_id WHERE d.team_id = ? ORDER BY d.updated_at DESC`,
    teamId,
  );
}

export function listComments(docId: number): Comment[] {
  return all<Comment>(
    `SELECT c.id, c.user_id, u.name AS user_name, c.quote, c.body, c.resolved, c.via_ai, c.created_at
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

/** 문서를 DB에 저장하고, 넣은/지운 글자 수를 그 사람(또는 그 사람의 AI) 몫으로 기록한다. */
function save(docId: number, doc: Y.Doc, userId: number, inserted: number, deleted: number, viaAi: boolean) {
  db.prepare("UPDATE docs SET state = ?, updated_at = datetime('now') WHERE id = ?").run(
    Y.encodeStateAsUpdate(doc),
    docId,
  );
  if (inserted || deleted) {
    db.prepare(
      "INSERT INTO doc_edits (doc_id, user_id, inserted, deleted, via_ai) VALUES (?, ?, ?, ?, ?)",
    ).run(docId, userId, inserted, deleted, viaAi ? 1 : 0);
  }
}

/**
 * 한 사람이 보낸 편집(Yjs 업데이트)을 문서에 적용하고, 넣은/지운 글자 수를 그 사람 몫으로 기록한다.
 * 이미 적용된 업데이트를 다시 보내면 변화가 없으므로 두 번 세지 않는다.
 */
export function applyEdit(docId: number, userId: number, update: Uint8Array) {
  const doc = load(docId);
  const text = doc.getText("body");
  let inserted = 0;
  let deleted = 0;
  const count = (e: Y.YTextEvent) => {
    for (const d of e.delta) {
      if (typeof d.insert === "string") inserted += d.insert.length;
      if (d.delete) deleted += d.delete;
    }
  };
  text.observe(count);
  try {
    const clients = new Set(Y.decodeUpdate(update).structs.map((s) => s.id.client));
    const mark = db.prepare("INSERT OR IGNORE INTO doc_clients (doc_id, client, user_id) VALUES (?, ?, ?)");
    for (const c of clients) mark.run(docId, c, userId);
    Y.applyUpdate(doc, update);
  } finally {
    text.unobserve(count);
  }
  save(docId, doc, userId, inserted, deleted, false);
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
  doc.transact(() => {
    if (del) text.delete(at + off, del);
    if (ins) text.insert(at + off, ins);
  });
  save(docId, doc, userId, ins.length, del, viaAi);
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
    if (!item.deleted && item.content instanceof Y.ContentString) {
      const userId = owner.get(item.id.client) ?? null;
      const last = runs[runs.length - 1];
      if (last && last.userId === userId) last.text += item.content.str;
      else runs.push({ text: item.content.str, userId });
    }
    item = item.right;
  }
  return runs;
}
