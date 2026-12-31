import "server-only";
import { all, db, get } from "./db";
import { listDocs } from "./docs";
import { listMembers, listTeams } from "./teams";
import type { Book, BookRole } from "./readingText";

/* 독서 기록: 탐구로 읽은 책 (books 표). 보고서 하나에 동기나 근거로 잇는다 */

const MAX = 300; // 한 사람이 적을 수 있는 책 수

/** 책을 이을 수 있는 내 보고서 (선생님으로 들어간 모둠은 뺀다) */
export function myDocs(userId: number): { id: number; title: string; team: string }[] {
  const out: { id: number; title: string; team: string }[] = [];
  for (const t of listTeams(userId)) {
    if (listMembers(t.id).find((m) => m.id === userId)?.role === "teacher") continue;
    for (const d of listDocs(t.id)) out.push({ id: d.id, title: d.title, team: t.name });
  }
  return out;
}

export function listBooks(userId: number): Book[] {
  return all<Book>(
    `SELECT b.id, b.title, b.author, b.quote, b.question, d.id AS doc_id, COALESCE(d.title, '') AS doc_title,
            CASE WHEN d.id IS NULL THEN '' ELSE b.role END AS role, b.read_on
     FROM books b LEFT JOIN docs d ON d.id = b.doc_id AND d.deleted_at IS NULL
     WHERE b.user_id = ? ORDER BY b.read_on DESC, b.id DESC`,
    userId,
  );
}

/** 보고서마다 이어진 책 (내 탐구 흐름) */
export function booksByDoc(userId: number): Map<number, Book[]> {
  const m = new Map<number, Book[]>();
  for (const b of listBooks(userId)) if (b.doc_id) m.set(b.doc_id, [...(m.get(b.doc_id) ?? []), b]);
  return m;
}

/** 새로 적거나 고친다. 고친 책의 id, 안 되면 0 */
export function saveBook(userId: number, x: Record<string, unknown>): number {
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const title = s(x.title, 120);
  if (!title) return 0;
  let docId: number | null = Number(x.doc_id) || null;
  if (docId && !myDocs(userId).some((d) => d.id === docId)) docId = null;
  const role: BookRole = docId ? (x.role === "근거" ? "근거" : "동기") : "";
  const day = s(x.read_on, 10);
  const readOn = /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : new Date().toISOString().slice(0, 10);
  const v = [title, s(x.author, 60), s(x.quote, 400), s(x.question, 200), docId, role, readOn] as const;
  const id = Number(x.id) || 0;
  if (id) {
    const r = db
      .prepare("UPDATE books SET title = ?, author = ?, quote = ?, question = ?, doc_id = ?, role = ?, read_on = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
      .run(...v, id, userId);
    return r.changes ? id : 0;
  }
  if (get<{ n: number }>("SELECT COUNT(*) n FROM books WHERE user_id = ?", userId)!.n >= MAX) return 0;
  const r = db.prepare("INSERT INTO books (user_id, title, author, quote, question, doc_id, role, read_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(userId, ...v);
  return Number(r.lastInsertRowid);
}

export function deleteBook(userId: number, id: number): boolean {
  return db.prepare("DELETE FROM books WHERE id = ? AND user_id = ?").run(id, userId).changes > 0;
}
