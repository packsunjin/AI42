import "server-only";
import { all, db, get } from "./db";
import type { LabNote } from "./labNote";

/** 문서의 실험 일지 (모둠이 같이 본다). 적은 때 순서 */
export const labNotes = (docId: number) =>
  all<LabNote>(
    "SELECT n.id, n.at, n.memo, n.value, n.unit, n.photo, n.trials, u.name AS by FROM lab_notes n JOIN users u ON u.id = n.user_id WHERE n.doc_id = ? ORDER BY n.at, n.id",
    docId,
  );

/** 적기. key 가 같은 줄이 이미 있으면 (끊겼다가 다시 보냄) 그 줄 */
export function addLabNote(docId: number, userId: number, n: Pick<LabNote, "at" | "memo" | "value" | "unit" | "photo"> & { trials?: string; key?: string }): number {
  const had = n.key ? get<{ id: number }>("SELECT id FROM lab_notes WHERE doc_id = ? AND user_id = ? AND ckey = ?", docId, userId, n.key) : undefined;
  if (had) return had.id;
  return Number(
    db
      .prepare("INSERT INTO lab_notes (doc_id, user_id, at, memo, value, unit, photo, trials, ckey) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(docId, userId, n.at, n.memo, n.value, n.unit, n.photo, n.trials ?? "", n.key ?? "").lastInsertRowid,
  );
}

/** 지우기: 적은 사람만 */
export function removeLabNote(docId: number, userId: number, id: number): boolean {
  if (!get("SELECT 1 FROM lab_notes WHERE id = ? AND doc_id = ? AND user_id = ?", id, docId, userId)) return false;
  db.prepare("DELETE FROM lab_notes WHERE id = ?").run(id);
  return true;
}
