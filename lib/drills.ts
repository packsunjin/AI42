import "server-only";
import { all, db, get } from "./db";

/** 질문 연습 기록. 무슨 답을 했는지는 본인만 보고, 모둠원과 선생님은 몇 개를 말할 수 있는지만 본다 */
export type Drill = { qid: string; answer: string; ok: number; seconds: number; tries: number };

export const drillsOf = (docId: number, userId: number) =>
  all<Drill>("SELECT qid, answer, ok, seconds, tries FROM drills WHERE doc_id = ? AND user_id = ?", docId, userId);

/** 사람마다 말할 수 있는 질문 수 */
export const drillCounts = (docId: number) =>
  Object.fromEntries(all<{ user_id: number; n: number }>("SELECT user_id, COUNT(*) n FROM drills WHERE doc_id = ? AND ok = 1 GROUP BY user_id", docId).map((r) => [r.user_id, r.n]));

/** 저장. 한 문서에 200개까지 */
export function saveDrill(docId: number, userId: number, x: { qid?: unknown; question?: unknown; answer?: unknown; ok?: unknown; seconds?: unknown }): boolean {
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const [qid, question] = [s(x.qid, 80), s(x.question, 300)];
  if (!qid || !question) return false;
  const old = get("SELECT 1 FROM drills WHERE doc_id = ? AND user_id = ? AND qid = ?", docId, userId, qid);
  if (!old && get<{ n: number }>("SELECT COUNT(*) n FROM drills WHERE doc_id = ? AND user_id = ?", docId, userId)!.n >= 200) return false;
  const seconds = Math.max(0, Math.min(3600, Math.round(Number(x.seconds) || 0)));
  db.prepare(
    `INSERT INTO drills (doc_id, user_id, qid, question, answer, ok, seconds) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (doc_id, user_id, qid) DO UPDATE SET question = excluded.question, answer = excluded.answer, ok = excluded.ok,
       seconds = excluded.seconds, tries = tries + 1, at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(docId, userId, qid, question, s(x.answer, 2000), x.ok === true ? 1 : 0, seconds);
  return true;
}
