import "server-only";
import { all, db, get } from "./db";
import { getDoc, peekText } from "./docs";
import { fitJosa } from "./josa";
import { COVER, paperOf } from "./paper";
import { myCheck } from "./summary";
import { listMembers } from "./teams";
import { asksOf } from "./viva";

/*
 * 면접 준비: 내 보고서마다 질문 연습(lib/viva.ts)이 뽑는 질문을 모으고,
 * 진로와 점검표에서 빈 곳으로 생기부 면접 공통 질문 3개를 짓는다. 답과 표시는 interview_answers.
 */

export type IvQ = { qid: string; q: string; why: string };
export type IvGroup = { id: string; title: string; sub: string; asks: IvQ[] };
export type IvMark = "" | "ok" | "again";
export type IvAnswer = { qid: string; answer: string; mark: IvMark; seconds: number; tries: number; at: string };

const PER_DOC = 8; // 보고서 하나에서 가져올 질문 수

export function interviewOf(userId: number, career: string): IvGroup[] {
  const { rows } = myCheck(userId, career);
  const groups: IvGroup[] = [];
  for (const r of rows) {
    const doc = getDoc(r.id);
    if (!doc) continue;
    const team = listMembers(doc.team_id).filter((m) => m.role !== "teacher").length > 1;
    const paper = paperOf(peekText(doc.id), { kind: doc.kind, title: doc.title, cover: { ...COVER, ai: false }, ai: "" });
    const asks = asksOf(paper, { kind: doc.kind, team })
      .slice(0, PER_DOC)
      .map((a) => ({ qid: `d${doc.id}:${a.id}`.slice(0, 120), q: a.q, why: a.why }));
    if (asks.length) groups.push({ id: `d${doc.id}`, title: doc.title, sub: `${r.subject} ${r.kind}`, asks });
  }
  // 생기부 공통 질문: 진로, 방법(근거가 빈 보고서부터), 후속 탐구(빈 보고서부터)
  const c = career.trim();
  const first = rows[0]?.title ?? "";
  const noCareer = rows.find((r) => !r.career);
  const noNumbers = rows.find((r) => !r.numbers);
  const noNext = rows.find((r) => !r.next);
  const g: IvQ[] = [
    c
      ? {
          qid: "g:career",
          q: `${c}${fitJosa(c, "을")} 꿈꾸게 된 계기는 무엇이고, ${noCareer?.title ?? first} 탐구와는 어떻게 이어지나요?`,
          why: "진로를 정한 때와 까닭, 탐구에서 그 진로와 맞닿은 장면 하나를 말해요.",
        }
      : { qid: "g:career", q: "희망 진로는 무엇이고, 지금까지 한 탐구와 어떻게 이어지나요?", why: "진로를 정한 까닭과 탐구에서 그 진로와 맞닿은 장면 하나를 말해요." },
    noNumbers
      ? {
          qid: "g:method",
          q: `${noNumbers.title}에서 왜 그 방법을 골랐나요? 무엇을 근거로 결론을 냈나요?`,
          why: "다른 방법과 견준 까닭, 직접 잰 값이나 찾은 자료를 숫자로 말해요.",
        }
      : {
          qid: "g:method",
          q: first ? `${first}에서 왜 그 방법을 골랐나요? 다른 방법은 생각해 봤나요?` : "탐구할 때 왜 그 방법을 골랐나요?",
          why: "고른 까닭, 바꾸지 않은 조건, 다시 한다면 바꿀 것을 말해요.",
        },
    noNext
      ? {
          qid: "g:next",
          q: `${noNext.title}${fitJosa(noNext.title, "을")} 하고 나서 더 알아보고 싶은 것은 무엇인가요?`,
          why: "남은 궁금증과 그것을 알아볼 방법을 한 가지씩 말해요.",
        }
      : {
          qid: "g:next",
          q: "탐구하면서 가장 어려웠던 점은 무엇이고, 어떻게 풀었나요?",
          why: "막혔던 장면, 해 본 방법, 거기서 배운 점을 차례로 말해요.",
        },
  ];
  return [{ id: "g", title: "생기부 공통", sub: c || "진로 미정", asks: g }, ...groups];
}

export const answersOf = (userId: number) =>
  all<IvAnswer>("SELECT qid, answer, mark, seconds, tries, at FROM interview_answers WHERE user_id = ?", userId);

/** 저장. 한 사람에 500개까지 */
export function saveAnswer(userId: number, x: { qid?: unknown; question?: unknown; answer?: unknown; mark?: unknown; seconds?: unknown }): boolean {
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const [qid, question] = [s(x.qid, 120), s(x.question, 300)];
  if (!qid || !question) return false;
  const mark = x.mark === "ok" || x.mark === "again" ? x.mark : "";
  const old = get("SELECT 1 FROM interview_answers WHERE user_id = ? AND qid = ?", userId, qid);
  if (!old && get<{ n: number }>("SELECT COUNT(*) n FROM interview_answers WHERE user_id = ?", userId)!.n >= 500) return false;
  const seconds = Math.max(0, Math.min(3600, Math.round(Number(x.seconds) || 0)));
  db.prepare(
    `INSERT INTO interview_answers (user_id, qid, question, answer, mark, seconds) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, qid) DO UPDATE SET question = excluded.question, answer = excluded.answer, mark = excluded.mark,
       seconds = excluded.seconds, tries = tries + 1, at = datetime('now')`,
  ).run(userId, qid, question, s(x.answer, 2000), mark, seconds);
  return true;
}
