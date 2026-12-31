import "server-only";
import { all, db, get } from "./db";
import { authorship } from "./docs";
import { headingLines } from "./docView";
import { chainOf, checkAnswer, scoreLine, STEP_NAME, wordsOf, type TailChain, type TailStep } from "./drillChain";
import { nounsOf } from "./nouns";
import { myStory } from "./summary";

/*
 * 꼬리 질문: 내 보고서에서 내가 직접 친 문장(lib/docs authorship)을 골라 꼬리 질문을 짓고,
 * 답은 interview_drills 에 쌓는다 (고치지 않고 늘 새 줄). 답은 본인만 본다.
 */

const PER_DOC = 3; // 보고서 하나에서 고를 문장
const DOCS = 6;
const FINISH = /[다요음함임됨]\.?$|[.!?]$/;

type Line = { text: string; at: number };

/** 문서에서 내가 친 글자가 60% 넘는 문장 */
function myLines(docId: number, userId: number): { lines: Line[]; mine: string; all: string } {
  const runs = authorship(docId);
  const text = runs.map((r) => r.text).join("");
  const owner = runs.flatMap((r) => Array<number | null>(r.text.length).fill(r.userId));
  const heads = headingLines(text);
  const lines: Line[] = [];
  let at = 0;
  text.split("\n").forEach((row, i) => {
    if (!heads.has(i) && !/^\s*[[|]/.test(row)) {
      const re = /[^.!?。]+[.!?。]?/g;
      for (let m = re.exec(row); m; m = re.exec(row)) {
        const raw = m[0];
        const lead = raw.length - raw.trimStart().length;
        const s = raw.trim().replace(/^[-*•·]\s*/, "");
        const start = at + m.index + lead;
        let me = 0;
        let n = 0;
        for (let j = 0; j < raw.trim().length; j++) {
          if (!/\S/.test(text[start + j])) continue;
          n++;
          if (owner[start + j] === userId) me++;
        }
        if (s.replace(/\s/g, "").length >= 12 && FINISH.test(s) && n && me / n >= 0.6) lines.push({ text: s, at: start });
      }
    }
    at += row.length + 1;
  });
  const mine = runs.filter((r) => r.userId === userId).map((r) => r.text).join("");
  return { lines, mine, all: text };
}

/** 내 보고서마다 물을 게 많은 문장 셋, 문장마다 꼬리 질문 넷 */
export function tailsOf(userId: number, career: string): TailChain[] {
  const out: TailChain[] = [];
  for (const it of myStory(userId).items.slice(0, DOCS)) {
    const { lines, mine, all: report } = myLines(it.id, userId);
    if (!lines.length) continue;
    const nouns = [...nounsOf(mine).entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([w]) => w);
    const top = [...lines]
      .sort((a, b) => scoreLine(b.text) - scoreLine(a.text))
      .slice(0, PER_DOC)
      .sort((a, b) => a.at - b.at);
    for (const l of top) {
      const c = chainOf({ docId: it.id, title: it.title, line: l.text, report, career });
      out.push({ ...c, words: wordsOf(l.text, report, nouns) });
    }
  }
  return out;
}

export type DrillRow = { sid: string; step: TailStep; answer: string; grounded: number; hits: string; at: string };

/** 문장·단계마다 가장 최근 답 */
export const lastDrills = (userId: number) =>
  all<DrillRow>(
    `SELECT sid, step, answer, grounded, hits, at FROM interview_drills d WHERE user_id = ?
       AND id = (SELECT MAX(id) FROM interview_drills WHERE user_id = d.user_id AND sid = d.sid AND step = d.step)`,
    userId,
  );

/** 저장. 서버가 다시 견준다. 한 사람에 3000줄까지 */
export function saveDrillAnswer(
  userId: number,
  career: string,
  x: { sid?: unknown; step?: unknown; answer?: unknown; seconds?: unknown; voice?: unknown },
): { grounded: boolean; hits: string[] } | null {
  const sid = typeof x.sid === "string" ? x.sid.slice(0, 40) : "";
  const step = typeof x.step === "string" && x.step in STEP_NAME ? (x.step as TailStep) : null;
  const answer = typeof x.answer === "string" ? x.answer.trim().slice(0, 2000) : "";
  if (!sid || !step || !answer) return null;
  const chain = tailsOf(userId, career).find((c) => c.sid === sid);
  if (!chain) return null;
  if (get<{ n: number }>("SELECT COUNT(*) n FROM interview_drills WHERE user_id = ?", userId)!.n >= 3000) return null;
  const q = chain.asks.find((a) => a.step === step)!.q;
  const r = checkAnswer(answer, chain.words);
  const seconds = Math.max(0, Math.min(3600, Math.round(Number(x.seconds) || 0)));
  db.prepare(
    "INSERT INTO interview_drills (user_id, doc_id, sid, step, question, line, answer, grounded, hits, seconds, voice) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(userId, chain.docId, sid, step, q, chain.line, answer, r.grounded ? 1 : 0, r.hits.join(","), seconds, x.voice === true ? 1 : 0);
  return r;
}
