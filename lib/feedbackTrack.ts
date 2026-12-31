import "server-only";
import { all, db, get } from "./db";
import { peekText } from "./docs";
import { headingLines } from "./docView";
import { publish } from "./events";
import type { FbItem, FbState, FbSummary } from "./feedbackTrackTypes";

/*
 * 피드백 반영: 사람이 단 댓글(AI 댓글 빼고)마다 반영했는지.
 * 댓글을 처음 볼 때 그 댓글이 가리키는 자리의 글을 남겨 두고(before),
 * 지금 그 자리 글이 달라졌으면 "고쳐짐"(auto). 학생이 반영함 / 안 할래요(이유)로 정할 수도 있다.
 */

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** 인용이 가리키는 자리: 소제목이면 그 아래 글, 아니면 인용이 든 줄. 인용이 없으면 "", 글에서 못 찾으면 null */
export function regionOf(text: string, quote: string): string | null {
  const q = quote.trim();
  if (!q) return "";
  const lines = text.split("\n");
  const heads = headingLines(text);
  // 소제목 인용은 "## 제목" 이든 "제목" 이든 같은 소제목으로 본다
  const bare = (x: string) => x.trim().replace(/^#+\s*/, "").trim();
  const h = lines.findIndex((l, i) => heads.has(i) && (l.trim() === q || bare(l) === bare(q)));
  if (h >= 0) {
    let j = h + 1;
    while (j < lines.length && !heads.has(j)) j++;
    return lines.slice(h + 1, j).join("\n").trim();
  }
  const at = text.indexOf(q);
  if (at < 0) return null;
  const s = text.lastIndexOf("\n", at - 1) + 1;
  let e = text.indexOf("\n", at + q.length);
  if (e < 0) e = text.length;
  return text.slice(s, e).trim();
}

const grams = (s: string) => {
  const t = norm(s);
  const out = new Set<string>();
  for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2));
  return out;
};

/** 인용을 못 찾을 때: 예전 글과 가장 닮은 줄 (고쳐 쓴 그 줄). 닮은 줄이 없으면 지운 것 */
function closest(text: string, before: string): string {
  const b = grams(before);
  if (!b.size) return "";
  let best = "";
  let score = 0;
  for (const line of text.split("\n")) {
    const g = grams(line);
    if (!g.size) continue;
    let same = 0;
    g.forEach((x) => b.has(x) && same++);
    const d = (2 * same) / (g.size + b.size);
    if (d > score) [best, score] = [line.trim(), d];
  }
  return score >= 0.3 ? best : "";
}

type Row = {
  id: number;
  who: string;
  teacher: number;
  quote: string;
  body: string;
  at: string;
  before: string | null;
  state: string | null;
  reason: string | null;
};

/** 문서의 피드백과 반영 상태. 처음 보는 댓글은 지금 글을 before 로 남긴다 */
export function feedbackList(docId: number): FbSummary {
  const rows = all<Row>(
    `SELECT c.id, u.name who, c.quote, c.body, c.created_at at, f.before, f.state, f.reason,
            EXISTS(SELECT 1 FROM docs d JOIN team_members m ON m.team_id = d.team_id
                   WHERE d.id = c.doc_id AND m.user_id = c.user_id AND m.role = 'teacher') teacher
     FROM comments c JOIN users u ON u.id = c.user_id LEFT JOIN feedback_track f ON f.comment_id = c.id
     WHERE c.doc_id = ? AND c.via_ai = 0 ORDER BY c.id`,
    docId,
  );
  if (!rows.length) return { total: 0, done: 0, skip: 0, items: [] };
  const text = peekText(docId);
  const add = db.prepare("INSERT OR IGNORE INTO feedback_track (comment_id, doc_id, before) VALUES (?, ?, ?)");
  const items: FbItem[] = rows.map((r) => {
    let before = r.before;
    if (before === null) {
      // 인용을 이미 못 찾으면 댓글 단 사람이 본 글은 인용 그 자체
      before = regionOf(text, r.quote) ?? r.quote.trim();
      add.run(r.id, docId, before);
    }
    const found = regionOf(text, r.quote);
    const now = found ?? closest(text, before);
    const changed = r.quote.trim() !== "" && norm(before) !== norm(now);
    const state: FbState = r.state === "done" || r.state === "skip" ? r.state : changed ? "auto" : "open";
    return { id: r.id, who: r.who, teacher: !!r.teacher, quote: r.quote, body: r.body, at: r.at, state, reason: r.reason ?? "", before, now, changed };
  });
  return {
    total: items.length,
    done: items.filter((i) => i.state === "done" || i.state === "auto").length,
    skip: items.filter((i) => i.state === "skip").length,
    items,
  };
}

/** 댓글을 단 그때의 글을 before 로 남긴다 (이미 있으면 그대로). 실패해도 댓글 달기는 막지 않는다 */
export function trackComment(docId: number, commentId: number, quote: string) {
  try {
    const text = peekText(docId);
    const before = regionOf(text, quote) ?? quote.trim();
    db.prepare("INSERT OR IGNORE INTO feedback_track (comment_id, doc_id, before) VALUES (?, ?, ?)").run(commentId, docId, before);
  } catch {
    /* 처음 볼 때 feedbackList 가 남긴다 */
  }
}

/** 선생님 표에 쓰는 반영 수 */
export function feedbackRate(docId: number) {
  const s = feedbackList(docId);
  return { total: s.total, done: s.done, skip: s.skip };
}

/** 반영함 done / 안 할래요 skip (이유 꼭) / 되돌리기 open */
export function markFeedback(doc: { id: number; team_id: number }, userId: number, commentId: number, state: string, reason: string): string | null {
  if (!["done", "skip", "open"].includes(state)) return "잘못된 요청이에요.";
  reason = reason.trim();
  if (state === "skip" && !reason) return "안 하는 이유를 적어 주세요.";
  if (reason.length > 200) return "이유는 200자까지 써 주세요.";
  const c = get<{ id: number }>("SELECT id FROM comments WHERE id = ? AND doc_id = ? AND via_ai = 0", commentId, doc.id);
  if (!c) return "피드백을 찾을 수 없어요.";
  feedbackList(doc.id); // before 를 먼저 남긴다
  db.prepare("UPDATE feedback_track SET state = ?, reason = ?, decided_by = ?, decided_at = datetime('now') WHERE comment_id = ?").run(
    state === "open" ? "" : state,
    state === "skip" ? reason : "",
    userId,
    commentId,
  );
  // 정한 피드백은 댓글 목록에서도 해결로
  db.prepare("UPDATE comments SET resolved = ? WHERE id = ?").run(state === "open" ? 0 : 1, commentId);
  publish(doc.team_id, { type: "comments", docId: doc.id });
  return null;
}
