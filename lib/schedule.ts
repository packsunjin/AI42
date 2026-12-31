/* 일정 짜기: 내는 날에서 거꾸로 세어 단계마다 날과 담당을 정한다. 화면과 서버 둘 다 쓰는 순수 함수 */

export type Step = { title: string; day: string; who: number | null };
export type Plan = { steps: Step[]; warn: string | null };
export type Mate = { id: number; name: string };

// [단계, 걸리는 몫]. 마지막 "내기"는 늘 내는 날
const INQUIRY: [string, number][] = [
  ["주제 정하기", 2],
  ["방법 정하기", 2],
  ["실험·조사", 4],
  ["결과 정리", 2],
  ["해석·결론", 2],
  ["점검", 1],
];
const TALK: [string, number][] = [
  ["주제 정하기", 2],
  ["방법 정하기", 2],
  ["실험·조사", 4],
  ["결과 정리", 2],
  ["해석·결론", 2],
  ["슬라이드", 2],
  ["연습", 1],
  ["점검", 1],
];
export const LAST = "내기";

/** 보고서 종류별 단계 (내기 빼고) */
export const stepsOf = (kind: string) => (kind === "slides" ? TALK : INQUIRY);

const DAY = 86400000;
const toMs = (d: string) => Date.parse(d + "T00:00:00Z");
export const addDays = (d: string, n: number) => new Date(toMs(d) + n * DAY).toISOString().slice(0, 10);
export const between = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / DAY);

/** 날이 모자라면 몫이 가장 작은 이웃 둘을 합쳐 n개로 줄인다 */
function squeeze(steps: [string, number][], n: number): [string, number][] {
  const s = steps.map(([t, w]) => [t, w] as [string, number]);
  while (s.length > Math.max(n, 1)) {
    let at = 0;
    for (let i = 1; i < s.length - 1; i++) if (s[i][1] + s[i + 1][1] < s[at][1] + s[at + 1][1]) at = i;
    s.splice(at, 2, [`${s[at][0]}, ${s[at + 1][0]}`, s[at][1] + s[at + 1][1]]);
  }
  return s;
}

/**
 * today 부터 due 까지. 단계마다 끝낼 날을 몫만큼 나눠 주고, 담당은 모둠원을 돌아가며.
 * 날이 단계보다 적으면 단계를 합치고 경고 한 줄.
 */
export function planSchedule(kind: string, due: string, today: string, mates: Mate[]): Plan {
  const n = between(today, due); // 내기 전까지 쓸 수 있는 날 수 (오늘 포함)
  if (n < 0) return { steps: [], warn: "내는 날이 지났어요." };
  const base = stepsOf(kind);
  const list = n < base.length ? squeeze(base, n) : base;
  const W = list.reduce((a, [, w]) => a + w, 0);
  const k = list.length;
  // 끝낼 날(오늘에서 며칠 뒤). 오늘이 내는 날이면 모두 오늘
  const ends: number[] = [];
  let cum = 0;
  for (let i = 0; i < k; i++) {
    cum += list[i][1];
    let e = n === 0 ? 0 : Math.round((cum / W) * n) - 1;
    if (n > 0) e = Math.min(Math.max(e, i === 0 ? 0 : ends[i - 1] + 1), n - (k - i));
    ends.push(Math.max(e, 0));
  }
  const who = (i: number) => (mates.length ? mates[i % mates.length].id : null);
  const steps: Step[] = list.map(([title], i) => ({ title, day: addDays(today, ends[i]), who: who(i) }));
  steps.push({ title: LAST, day: due, who: who(k) });
  const warn = n < base.length ? (n === 0 ? "오늘이 내는 날이라 한 번에 몰았어요." : `남은 날이 ${n}일뿐이라 단계를 합쳤어요.`) : null;
  return { steps, warn };
}
