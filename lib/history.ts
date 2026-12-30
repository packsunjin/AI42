import "server-only";
import * as Y from "yjs";
import { all, db, get } from "./db";
import { docState, docText, saveVersion } from "./docs";
import { fineEdits } from "./draft";
import { fromBack } from "./gaps";
import { bodyOf, cellEdit, cellsOf, sameBody } from "./sectionClaim";

/**
 * 칸마다 고친 기록. 편집기가 몇 초마다 "나 여기 있어요"를 보낼 때 서버가 칸 글을 보고,
 * 바뀐 칸만 그 칸에 있던 사람 이름으로 남긴다. 같은 사람이 3분 안에 또 고치면 한 줄로 합친다.
 * 예전 문서는 버전 기록(doc_versions)에서 칸 글을 뽑아 같이 보여 준다.
 */

export type Step = { id: string; at: string; name: string | null; chars: number; text: string; label: string };

type Row = { id: number; cell: string; user_id: number | null; text: string; label: string; at: string; fresh: number };

/** here: 지금 칸에 있는 사람들. poster: 소식을 보낸 사람 (그 칸에 있으면 먼저) */
export function snapshot(docId: number, poster: number, here: { id: number; cell: string }[]) {
  const text = docText(docId);
  const cells = cellsOf(text);
  if (!cells.length) return;
  const last = new Map(
    all<Row>(
      `SELECT id, cell, user_id, text, label, at, at > datetime('now', '-3 minutes') fresh FROM section_history
       WHERE id IN (SELECT MAX(id) FROM section_history WHERE doc_id = ? GROUP BY cell)`,
      docId,
    ).map((r) => [r.cell, r]),
  );
  // 처음 보는 칸은 마지막 버전에 있던 그 칸 글과 견준다
  let base: { text: string; cells: ReturnType<typeof cellsOf> } | null = null;
  const fromVersion = (key: string) => {
    if (!base) {
      const t = get<{ text: string }>("SELECT text FROM doc_versions WHERE doc_id = ? ORDER BY id DESC LIMIT 1", docId)?.text ?? "";
      base = { text: t, cells: cellsOf(t) };
    }
    const b = base.cells.find((x) => x.key === key);
    return b ? bodyOf(base.text, b) : "";
  };
  let editors: number[] | null = null;
  const recent = () =>
    (editors ??= all<{ user_id: number }>(
      "SELECT user_id FROM doc_edits WHERE doc_id = ? AND created_at > datetime('now', '-2 minutes') GROUP BY user_id ORDER BY MAX(id) DESC",
      docId,
    ).map((r) => r.user_id));
  for (const c of cells) {
    const body = bodyOf(text, c);
    const prev = last.get(c.key);
    if (prev ? sameBody(prev.text, body) : sameBody(fromVersion(c.key), body)) continue;
    const inCell = here.filter((h) => h.cell === c.key).map((h) => h.id);
    // 그 칸에 있던 사람 가운데 방금 글을 고친 사람이 먼저
    const who = recent().find((id) => inCell.includes(id)) ?? (inCell.includes(poster) ? poster : inCell[0]) ?? recent()[0] ?? null;
    if (prev && prev.fresh && prev.user_id === who && !prev.label) db.prepare("UPDATE section_history SET text = ?, at = datetime('now') WHERE id = ?").run(body, prev.id);
    else db.prepare("INSERT INTO section_history (doc_id, cell, user_id, text) VALUES (?, ?, ?, ?)").run(docId, c.key, who, body);
  }
}

/** 한 칸이 걸어온 길, 최근 것부터. 맨 위가 지금 글 */
export function timeline(docId: number, key: string): Step[] {
  const steps: (Step & { k: number })[] = [];
  const versions = all<{ id: number; at: string; name: string | null; text: string; label: string }>(
    `SELECT v.id, v.created_at at, u.name, v.text, v.label FROM doc_versions v LEFT JOIN users u ON u.id = v.user_id
     WHERE v.doc_id = ? ORDER BY v.id DESC LIMIT 200`,
    docId,
  );
  for (const v of versions) {
    const c = cellsOf(v.text).find((x) => x.key === key);
    if (c) steps.push({ id: `v${v.id}`, at: v.at, name: v.name, text: bodyOf(v.text, c), label: v.label, chars: 0, k: 0 });
  }
  const rows = all<{ id: number; at: string; name: string | null; text: string; label: string }>(
    `SELECT h.id, h.at, u.name, h.text, h.label FROM section_history h LEFT JOIN users u ON u.id = h.user_id
     WHERE h.doc_id = ? AND h.cell = ? ORDER BY h.id DESC LIMIT 300`,
    docId,
    key,
  );
  for (const r of rows) steps.push({ id: `h${r.id}`, at: r.at, name: r.name, text: r.text, label: r.label, chars: 0, k: 1 });
  steps.sort((a, b) => (a.at === b.at ? a.k - b.k : a.at < b.at ? -1 : 1));
  // 바로 앞과 같은 글은 뺀다 (버전 기록에는 이 칸이 안 바뀐 것도 많다)
  const out: Step[] = [];
  for (const s of steps) {
    const prev = out[out.length - 1];
    if (prev && sameBody(prev.text, s.text)) continue;
    out.push({ id: s.id, at: s.at, name: s.name, text: s.text, label: s.label, chars: s.text.replace(/\s/g, "").length });
  }
  return out.reverse();
}

/**
 * 한 칸만 예전 글로 되돌린다. 되돌리기 전 글을 먼저 남겨서 다시 되돌릴 수 있다.
 * 되돌린 글자는 누구의 기여로도 세지 않는다 (lib/docs.ts restoreVersion 과 같게).
 * 성공하면 다른 사람에게 보낼 Yjs 업데이트, 아니면 까닭
 */
export function restoreCell(docId: number, userId: number, key: string, stepId: string): Uint8Array | string {
  const step = timeline(docId, key).find((s) => s.id === stepId);
  if (!step) return "그 기록을 찾을 수 없어요.";
  docState(docId); // 문서를 메모리에 올린다 (lib/docs.ts 의 load)
  const doc = (globalThis as unknown as { __ydocs: Map<number, Y.Doc> }).__ydocs.get(docId);
  if (!doc) return "문서를 열 수 없어요.";
  const text = doc.getText("body");
  const cur = text.toString();
  const cell = cellsOf(cur).find((c) => c.key === key);
  if (!cell) return "그 칸이 지금 글에 없어요.";
  const now = bodyOf(cur, cell);
  if (sameBody(now, step.text)) return "지금 글과 같아요.";
  saveVersion(docId, userId, "칸 되돌리기 전", cur);
  const edit = cellEdit(cell, step.text);
  const edits = cell.open ? [edit] : fineEdits(cur, [edit]);
  const before = Y.encodeStateVector(doc);
  doc.transact(() => {
    for (const [a, b, next] of fromBack(edits)) {
      if (b > a) text.delete(a, b - a);
      if (next) text.insert(a, next);
    }
  });
  db.prepare("UPDATE docs SET state = ?, updated_at = datetime('now') WHERE id = ?").run(Y.encodeStateAsUpdate(doc), docId);
  db.prepare("INSERT INTO section_history (doc_id, cell, user_id, text, label) VALUES (?, ?, ?, ?, '되돌림')").run(docId, key, userId, step.text);
  return Y.encodeStateAsUpdate(doc, before);
}
