import { dueIn, type Who } from "./chatTask";

/*
 * 회의록 "할 일" 칸의 한 줄 → 할 일 (AI 없이 규칙으로). import 는 chatTask 뿐이라 node 로 바로 시험할 수 있다.
 *   "자료 찾기 - 김민수, 금요일까지" → 자료 찾기 (김민수, 금요일)
 *   "서연: 설문지 만들기 1/5"        → 설문지 만들기 (이서연, 1월 5일)
 *   "결론 초안 쓰기"                 → 결론 초안 쓰기 (맡은 사람 없음)
 */
export type Line = { title: string; who: number | null; due: string | null };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TAIL = "(?:님|이가|이는|이랑|가|는|은|이)?";

/** 줄에서 모둠원 이름(성 빼고 불러도)을 찾아 뺀다 */
function whoIn(s: string, crew: Who[]): { who: number | null; rest: string } {
  for (const m of crew) {
    const names = [m.name, ...(m.name.length >= 3 ? [m.name.slice(1)] : [])];
    for (const n of names) {
      const re = new RegExp(`(^|[\\s,:(/·-])${esc(n)}${TAIL}(?=$|[\\s,:)/·-])`);
      if (re.test(s)) return { who: m.id, rest: s.replace(re, "$1 ") };
    }
  }
  return { who: null, rest: s };
}

export function lineTask(line: string, crew: Who[], today: string): Line | null {
  let s = line.replace(/^\s*(?:[-*•·]|\d+[.)]|\[\s?\])\s*/, "").trim();
  if (!s) return null;
  const w = whoIn(s, crew);
  const d = dueIn(w.rest, today);
  s = d.rest
    .replace(/\(\s*\)/g, " ")
    .replace(/(?:^|\s)(?:담당|맡음|맡기|까지)\s*[:,]?(?=\s|$)/g, " ")
    .replace(/\s*[-:,/·]\s*(?=[-:,/·]|$)/g, "")
    .replace(/^[\s\-:,/·]+|[\s\-:,/·]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (s.length < 2 || s.length > 100 || !/[가-힣a-zA-Z]/.test(s)) return null;
  return { title: s, who: w.who, due: d.due };
}

/** 할 일 칸 전체 → 줄마다 할 일 (같은 이름은 한 번, 많아야 20개) */
export function linesOf(text: string, crew: Who[], today: string): Line[] {
  const out: Line[] = [];
  for (const l of text.split("\n")) {
    const t = lineTask(l, crew, today);
    if (t && !out.some((o) => o.title === t.title)) out.push(t);
  }
  return out.slice(0, 20);
}
