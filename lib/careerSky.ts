import "server-only";
import { careersOf } from "./careers";
import { myPart, myStory } from "./summary";
import { followLinks } from "./followUp";

/*
 * 진로 별자리 (/story/sky): 내 보고서마다 키워드 별자리 하나, 가운데에 진로 별.
 * 같은 키워드가 나온 보고서끼리 선, 앞 보고서의 후속 탐구 문장이 뒤 보고서로 이어지면 굵은 선.
 * 진로를 말한 보고서는 진로 별과 금빛 선으로 잇고 안쪽 고리에 둔다. AI 없이 규칙으로.
 */

export const SKY = 1000; // viewBox 한 변
const MID = SKY / 2;
const CAREER = /진로|꿈|되고\s*싶|희망|학과|전공|직업|직무/;
const NEXT = /더\s*알아보|후속|다음에는|앞으로|추가로|해\s*보고\s*싶|탐구하고\s*싶|알아보고\s*싶|확장/;

export type SkyStar = { word: string; x: number; y: number; r: number; shared: boolean; goal: boolean };
export type SkyReport = {
  id: number;
  title: string;
  team: string;
  day: string;
  kind: string;
  career: boolean;
  x: number;
  y: number;
  c: string;
  stars: SkyStar[];
};
export type SkyLink = { a: number; b: number; words: string[]; follow: boolean };
export type Sky = { careers: string[]; reports: SkyReport[]; links: SkyLink[]; connected: number };

const PALETTE = ["#7aa2ff", "#c084fc", "#f472b6", "#5eead4", "#fbbf24", "#60a5fa", "#fb923c", "#a3e635"];

/** "식품공학자, 의학" → 식품공학자, 식품공학, 의학 */
function careerWords(careers: string[]): string[] {
  return [...new Set(careers.flatMap((c) => c.split(/[\s./·]+/)).flatMap((w) => (w.length >= 3 ? [w, w.slice(0, -1)] : w.length === 2 ? [w] : [])))];
}

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sentences = (t: string) => t.split(/(?<=[.!?。])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

export function careerSky(userId: number, career: string): Sky {
  const careers = careersOf(career);
  const cw = careerWords(careers);
  const { items, links } = myStory(userId);
  const count = new Map<string, number>();
  for (const i of items) for (const w of i.words) count.set(w, (count.get(w) ?? 0) + 1);

  const texts = new Map<number, string>();
  for (const i of items) {
    const p = myPart(i.id, userId);
    texts.set(i.id, p.text.replace(/\s/g, "").length >= 30 ? p.text : p.all);
  }
  const mentions = (id: number) => {
    const t = texts.get(id) ?? "";
    return cw.some((w) => t.includes(w)) || sentences(t).some((s) => CAREER.test(s) && s.length >= 8);
  };

  const n = items.length;
  const reports: SkyReport[] = items.map((i, k) => {
    const on = careers.length > 0 && mentions(i.id);
    const a = -Math.PI / 2 + (k * 2 * Math.PI) / Math.max(n, 1) + (n === 1 ? 0.6 : 0);
    const R = n === 1 ? 230 : on ? 230 : 365;
    const x = MID + Math.cos(a) * R;
    const y = MID + Math.sin(a) * R;
    const rnd = seeded(i.id * 7919);
    const m = i.words.length;
    const ring = n > 10 ? 52 : 74;
    const stars = i.words.map((w, j) => {
      const t = a + Math.PI + ((j + 0.5) * 2 * Math.PI) / Math.max(m, 1) + (rnd() - 0.5) * 0.5;
      const d = ring * (0.75 + rnd() * 0.45);
      const shared = (count.get(w) ?? 0) > 1;
      return {
        word: w,
        x: Math.round(x + Math.cos(t) * d),
        y: Math.round(y + Math.sin(t) * d),
        r: shared ? 4.2 : 2.8,
        shared,
        goal: cw.some((c) => c.length >= 2 && (w.includes(c) || c.includes(w))),
      };
    });
    return { id: i.id, title: i.title, team: i.team, day: i.day, kind: i.kind, career: on, x: Math.round(x), y: Math.round(y), c: PALETTE[k % PALETTE.length], stars };
  });

  const out: SkyLink[] = links.map((l) => {
    const said = sentences(texts.get(l.from) ?? "").filter((s) => NEXT.test(s)).join(" ");
    return { a: l.from, b: l.to, words: l.words, follow: !!said && l.words.some((w) => said.includes(w)) };
  });
  // "이어서 보고서 만들기"로 이은 보고서는 키워드가 안 겹쳐도 후속 탐구 선으로
  for (const c of followLinks(items.map((i) => i.id))) {
    const l = out.find((x) => x.a === c.from && x.b === c.to);
    if (l) l.follow = true;
    else out.push({ a: c.from, b: c.to, words: [], follow: true });
  }
  return { careers, reports, links: out, connected: reports.filter((r) => r.career).length };
}
