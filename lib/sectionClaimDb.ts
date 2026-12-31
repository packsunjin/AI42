import "server-only";
import { all, db, get } from "./db";

/* ---------- 지금 누가 어느 칸에 있나 (메모리, 30초 안에 소식이 온 사람만) ---------- */

type Here = { id: number; name: string; cell: string | null; t: number };
const g = globalThis as unknown as { __cellHere?: Map<number, Map<number, Here>> };
const hereMap = g.__cellHere ?? (g.__cellHere = new Map());
const FRESH = 30_000;

export function markHere(docId: number, user: { id: number; name: string }, cell: string | null) {
  if (!hereMap.has(docId)) hereMap.set(docId, new Map());
  const m = hereMap.get(docId)!;
  if (cell === null) m.delete(user.id);
  else m.set(user.id, { id: user.id, name: user.name, cell: cell.slice(0, 120), t: Date.now() });
}

export function hereList(docId: number): { id: number; name: string; cell: string }[] {
  const now = Date.now();
  const out: { id: number; name: string; cell: string }[] = [];
  for (const [k, h] of hereMap.get(docId) ?? []) {
    if (now - h.t > FRESH) hereMap.get(docId)!.delete(k);
    else if (h.cell) out.push({ id: h.id, name: h.name, cell: h.cell });
  }
  return out;
}

/* ---------- 칸 맡기 ---------- */

export type Claim = { cell: string; id: number; name: string };

export const claimsOf = (docId: number) =>
  all<Claim>("SELECT c.cell, c.user_id id, u.name FROM section_claims c JOIN users u ON u.id = c.user_id WHERE c.doc_id = ?", docId);

/** 맡거나 내려놓는다. 남이 맡은 칸은 force 일 때만 넘겨받는다. 안 되면 까닭 */
export function setClaim(docId: number, userId: number, cell: string, on: boolean, force: boolean): string | null {
  cell = cell.slice(0, 120);
  const cur = get<{ user_id: number }>("SELECT user_id FROM section_claims WHERE doc_id = ? AND cell = ?", docId, cell);
  if (!on) {
    if (cur && cur.user_id !== userId && !force) return "남이 맡은 칸이에요.";
    db.prepare("DELETE FROM section_claims WHERE doc_id = ? AND cell = ?").run(docId, cell);
    return null;
  }
  if (cur && cur.user_id !== userId && !force) return "벌써 다른 사람이 맡았어요.";
  db.prepare("INSERT INTO section_claims (doc_id, cell, user_id) VALUES (?, ?, ?) ON CONFLICT (doc_id, cell) DO UPDATE SET user_id = excluded.user_id, at = datetime('now')").run(docId, cell, userId);
  return null;
}
