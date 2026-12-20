import "server-only";
import * as Y from "yjs";
import { all, db, get } from "./db";

export type DocRow = {
  id: number;
  team_id: number;
  title: string;
  creator_id: number;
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
  created_at: string;
};

export function getDoc(docId: number): DocRow | undefined {
  return get<DocRow>(
    "SELECT id, team_id, title, creator_id, created_at, updated_at FROM docs WHERE id = ?",
    docId,
  );
}

export function listDocs(teamId: number) {
  return all<DocRow & { creator_name: string }>(
    `SELECT d.id, d.team_id, d.title, d.creator_id, d.created_at, d.updated_at, u.name AS creator_name
     FROM docs d JOIN users u ON u.id = d.creator_id WHERE d.team_id = ? ORDER BY d.updated_at DESC`,
    teamId,
  );
}

export function listComments(docId: number): Comment[] {
  return all<Comment>(
    `SELECT c.id, c.user_id, u.name AS user_name, c.quote, c.body, c.resolved, c.created_at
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

export const docState = (docId: number) => Y.encodeStateAsUpdate(load(docId));
export const docText = (docId: number) => load(docId).getText("body").toString();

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
    Y.applyUpdate(doc, update);
  } finally {
    text.unobserve(count);
  }
  db.prepare("UPDATE docs SET state = ?, updated_at = datetime('now') WHERE id = ?").run(
    Y.encodeStateAsUpdate(doc),
    docId,
  );
  if (inserted || deleted) {
    db.prepare("INSERT INTO doc_edits (doc_id, user_id, inserted, deleted) VALUES (?, ?, ?, ?)").run(
      docId,
      userId,
      inserted,
      deleted,
    );
  }
}
