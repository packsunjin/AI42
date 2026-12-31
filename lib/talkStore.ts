import "server-only";
import { all, db, get } from "./db";
import type { DocRow } from "./docs";
import { publish } from "./events";
import type { TalkQuestion } from "./talk";

/* 발표 청중 질문. 모둠원과 선생님이 발표 장마다 질문을 남기고, 발표자가 답을 적어 둔다 */

type Row = { id: number; slide_id: string; slide_title: string; user_id: number; name: string; text: string; answer: string; answered: string | null; created_at: string };

export const talkQuestions = (docId: number): TalkQuestion[] =>
  all<Row>(
    `SELECT q.id, q.slide_id, q.slide_title, q.user_id, u.name, q.text, q.answer, a.name AS answered, q.created_at
     FROM talk_questions q JOIN users u ON u.id = q.user_id LEFT JOIN users a ON a.id = q.answered_by
     WHERE q.doc_id = ? ORDER BY q.created_at, q.id`,
    docId,
  ).map((r) => ({ id: r.id, slide: r.slide_id, slideTitle: r.slide_title, by: r.user_id, name: r.name, text: r.text, answer: r.answer, answeredBy: r.answered ?? "", at: r.created_at }));

const tell = (doc: DocRow) => publish(doc.team_id, { type: "talk", docId: doc.id });

export function askTalk(doc: DocRow, userId: number, slide: string, title: string, text: string) {
  db.prepare("INSERT INTO talk_questions (doc_id, slide_id, slide_title, user_id, text) VALUES (?, ?, ?, ?, ?)").run(doc.id, slide.slice(0, 160), title.slice(0, 160), userId, text.slice(0, 300));
  tell(doc);
}

export function answerTalk(doc: DocRow, userId: number, id: number, answer: string) {
  const ok = db.prepare("UPDATE talk_questions SET answer = ?, answered_by = ? WHERE id = ? AND doc_id = ?").run(answer.slice(0, 600), answer ? userId : null, id, doc.id).changes > 0;
  if (ok) tell(doc);
  return ok;
}

/** 지우기: 남긴 사람이나, 선생님이 아닌 모둠원 */
export function dropTalk(doc: DocRow, userId: number, id: number, member: boolean) {
  const q = get<{ user_id: number }>("SELECT user_id FROM talk_questions WHERE id = ? AND doc_id = ?", id, doc.id);
  if (!q || (q.user_id !== userId && !member)) return false;
  db.prepare("DELETE FROM talk_questions WHERE id = ?").run(id);
  tell(doc);
  return true;
}
