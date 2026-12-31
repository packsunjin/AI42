import "server-only";
import { diffWordsWithSpace } from "diff";
import { all, db, get } from "./db";
import { docState, docText, saveVersion } from "./docs";
import { toB64 } from "./b64";

/** 제출본: 낸 때의 글을 얼려 둔다 (doc_submissions, 지우지 않고 새 줄만). 내고 나서도 계속 고칠 수 있다. */
export type Submission = { id: number; user_id: number | null; name: string | null; chars: number; created_at: string };

export function submit(docId: number, userId: number): number {
  const text = docText(docId);
  const id = Number(
    db.prepare("INSERT INTO doc_submissions (doc_id, user_id, text, state) VALUES (?, ?, ?, ?)").run(docId, userId, text, toB64(docState(docId))).lastInsertRowid,
  );
  saveVersion(docId, userId, "제출본", text); // 버전 기록에도 이름 붙여 남긴다
  return id;
}

export const listSubmissions = (docId: number) =>
  all<Submission>(
    `SELECT s.id, s.user_id, u.name, length(s.text) chars, s.created_at FROM doc_submissions s
     LEFT JOIN users u ON u.id = s.user_id WHERE s.doc_id = ? ORDER BY s.id DESC`,
    docId,
  );

export const submissionText = (docId: number, id: number) =>
  get<{ text: string }>("SELECT text FROM doc_submissions WHERE doc_id = ? AND id = ?", docId, id)?.text ?? null;

export const lastSubmission = (docId: number) =>
  get<{ id: number; text: string; created_at: string }>("SELECT id, text, created_at FROM doc_submissions WHERE doc_id = ? ORDER BY id DESC LIMIT 1", docId);

/** 여러 문서의 마지막 제출 때 (선생님 수업 화면) */
export function submittedAt(docIds: number[]): Map<number, string> {
  if (!docIds.length) return new Map();
  const rows = all<{ doc_id: number; at: string }>(
    `SELECT doc_id, MAX(created_at) at FROM doc_submissions WHERE doc_id IN (${docIds.map(() => "?").join(",")}) GROUP BY doc_id`,
    ...docIds,
  );
  return new Map(rows.map((r) => [r.doc_id, r.at]));
}

/** 고친 곳 수: 바뀐 말이 이어진 덩어리 하나를 한 곳으로 센다 (사이 빈칸 하나는 이어진 것으로) */
export function changedSpots(before: string, now: string): number {
  if (before === now) return 0;
  let n = 0;
  let inRun = false;
  for (const p of diffWordsWithSpace(before, now)) {
    if (p.added || p.removed) {
      if (!inRun) n++;
      inRun = true;
    } else if (p.value.length > 1 || !/^\s$/.test(p.value)) inRun = false;
  }
  return n;
}

/** "12월 20일" (한국 시간) */
export function dayLabel(at: string): string {
  const d = new Date(at.replace(" ", "T") + "Z");
  return d.toLocaleDateString("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" });
}

/** 문서 화면 위 줄에 쓸 요약 */
export function submissionSummary(docId: number, now = docText(docId)) {
  const s = lastSubmission(docId);
  if (!s) return null;
  return { id: s.id, at: s.created_at, day: dayLabel(s.created_at), spots: changedSpots(s.text, now) };
}
