import { secondsOf, sentencesOf, speak } from "./brief";
import type { Slide } from "./deck";

/*
 * 발표 준비. 대본을 고른 발표 시간에 맞추기, 문서 그림이 발표에 들어갔는지 보기.
 * AI 없이: 문장 무게(숫자, 까닭, 결과)를 보고 덜 중요한 문장부터 빼거나, 문서에서 더 가져온다.
 * 청중 질문은 lib/talkStore.ts.
 */

export const FLIP = 2; // 장을 넘기는 시간 (초)
export const talkSeconds = (slides: Slide[]) => slides.reduce((n, s) => n + secondsOf(s.script), 0) + slides.length * FLIP;

const NUM = /\d/;
const WHY = /때문|따라서|그래서|결과|까닭|이유|가설|예상|비교|차이|높|낮|늘|줄/;
const EMPTY = /꾸준히|앞으로도|뜻깊|보람|소중한|의미 있는 시간|많은 것을 배/;
/** 남길 만한 문장인지. 첫 문장은 장을 여는 말이라 아낀다 */
const value = (s: string, i: number) => (i === 0 ? 3 : 0) + (NUM.test(s) ? 2 : 0) + (WHY.test(s) ? 1 : 0) - (EMPTY.test(s) ? 3 : 0) - (s.length > 80 ? 0.5 : 0);

export type Fit = { slides: Slide[]; cut: number; added: number; before: number; after: number };

/**
 * 대본을 goal 초에 맞춘다. 길면 덜 중요한 문장부터 빼고(장마다 한 문장은 남김),
 * 짧으면 more(같은 장의 더 긴 대본, 보통 10분짜리로 만든 것)에서 아직 안 한 문장을 가져온다.
 * 처음/끝 장(title, end)과 대본이 빈 장은 건드리지 않는다.
 */
export function fitTalk(slides: Slide[], goal: number, more: Map<string, string> = new Map()): Fit {
  const parts = slides.map((s) => (s.look === "title" || s.look === "end" ? null : sentencesOf(s.script)));
  const total = () => parts.reduce((n, p, i) => n + (p ? p.reduce((m, x) => m + secondsOf(x), 0) : secondsOf(slides[i].script)), 0) + slides.length * FLIP;
  const before = talkSeconds(slides);
  let cut = 0;
  let added = 0;
  // 길면: 가장 덜 중요한 문장을 하나씩. 같은 값이면 긴 장에서
  while (total() > goal) {
    let pi = -1, pk = -1, pw = Infinity;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p || p.length < 2) continue;
      const len = p.reduce((m, x) => m + secondsOf(x), 0);
      for (let k = 1; k < p.length; k++) {
        const w = value(p[k], k) - len / 60;
        if (w < pw) [pi, pk, pw] = [i, k, w];
      }
    }
    if (pi < 0) break;
    const [i, k] = [pi, pk];
    parts[i]!.splice(k, 1);
    cut++;
  }
  // 짧으면 (목표의 90% 아래): 문서에서 더 가져온다. 중요한 문장부터, 넘치지 않게
  if (total() < goal * 0.9) {
    const pool = slides.flatMap((s, i) => {
      const p = parts[i];
      const extra = more.get(s.id);
      if (!p || !extra) return [];
      const have = new Set(p.map((x) => x.replace(/\s/g, "")));
      return sentencesOf(extra).filter((x) => !have.has(x.replace(/\s/g, ""))).map((x, k) => ({ i, x: speak(x), w: value(x, k + 1) }));
    });
    pool.sort((a, b) => b.w - a.w);
    for (const c of pool) {
      if (total() + secondsOf(c.x) > goal) continue;
      parts[c.i]!.push(c.x);
      added++;
      if (total() >= goal * 0.9) break;
    }
  }
  const out = slides.map((s, i) => (parts[i] ? { ...s, script: parts[i]!.join(" ") } : s));
  return { slides: out, cut, added, before, after: talkSeconds(out) };
}

/** 장마다 말할 시간 몫 (초). 그림 장은 조금 더 */
export function shareOf(slides: Slide[], goal: number): Map<string, number> {
  const w = slides.map((s) => (s.look === "title" || s.look === "end" ? 0.4 : s.look === "pic" ? 1.2 : s.look === "refs" ? 0.2 : 1));
  const sum = w.reduce((a, b) => a + b, 0) || 1;
  const room = goal - slides.length * FLIP;
  return new Map(slides.map((s, i) => [s.id, Math.max(5, Math.round((room * w[i]) / sum))]));
}

/** 발표에 아직 안 들어간 문서 그림 (그래프, 사진). 표는 그래프가 대신하는 일이 많아 빼고 센다 */
export function missingPics<T extends { t: string; title: string; name?: string }>(pics: [string, T][], slides: Slide[]): [string, T][] {
  const has = new Set(slides.flatMap((s) => (s.pic ? [JSON.stringify(s.pic)] : [])));
  return pics.filter(([, p]) => p.t !== "table" && !has.has(JSON.stringify(p)));
}

/* ---------- 청중 질문 (화면 쪽 모양) ---------- */

export type TalkQuestion = {
  id: number;
  slide: string; // 장 id
  slideTitle: string;
  by: number;
  name: string;
  text: string;
  answer: string;
  answeredBy: string;
  at: string;
};
