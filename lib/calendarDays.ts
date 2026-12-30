// 수행평가 달력의 날짜 셈 (서버와 화면 둘 다 쓴다). 날은 "2026-12-28" 글, 한 주는 월요일부터

export type CalItem = {
  key: string;
  kind: "due" | "task";
  day: string;
  title: string;
  team: string;
  subject: string;
  href: string;
};
export type Exam = { id: number; name: string; start: string; end: string };

const ms = (d: string) => Date.parse(d + "T00:00:00Z");
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => iso(ms(d) + n * 86400000);
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(ms(s));
/** 그 주 월요일 */
export const weekStart = (d: string) => addDays(d, -((new Date(ms(d)).getUTCDay() + 6) % 7));
/** 달의 첫날 "2026-12-01" */
export const monthStart = (d: string) => d.slice(0, 8) + "01";
export function addMonths(d: string, n: number) {
  const x = new Date(ms(monthStart(d)));
  x.setUTCMonth(x.getUTCMonth() + n);
  return iso(x.getTime());
}
/** 달력에 그릴 날: 첫 주 월요일부터 마지막 주 일요일까지 */
export function monthDays(d: string): string[] {
  const first = monthStart(d);
  const last = addDays(addMonths(first, 1), -1);
  const out: string[] = [];
  for (let x = weekStart(first); x <= addDays(weekStart(last), 6); x = addDays(x, 1)) out.push(x);
  return out;
}
export const weekDays = (d: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(d), i));
export const between = (a: string, b: string) => Math.round((ms(b) - ms(a)) / 86400000);
/** "12월 28일" */
export const md = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`;
/** "12월 14~18일", 달이 다르면 "12월 30일~1월 3일" */
export const span = (a: string, b: string) => (a === b ? md(a) : a.slice(0, 7) === b.slice(0, 7) ? `${md(a)}~${Number(b.slice(8))}일`.replace(/일~/, "~") : `${md(a)}~${md(b)}`);
export const dday = (from: string, d: string) => {
  const n = between(from, d);
  return n === 0 ? "D-day" : n > 0 ? `D-${n}` : `D+${-n}`;
};

// 과목마다 한 색. 많이 나오는 과목은 정해 두고 나머지는 이름으로 고른다
const FIXED: Record<string, string> = {
  생명과학: "#14a37a",
  화학: "#3d7bff",
  물리학: "#7a5af8",
  지구과학: "#0e9fb8",
  통합과학: "#2f9e44",
  과학: "#2f9e44",
  수학: "#e8890c",
  국어: "#e5383b",
  영어: "#d6336c",
  역사: "#9c6b30",
  통합사회: "#5c7cfa",
  사회: "#5c7cfa",
  정보: "#495057",
};
const MORE = ["#c2255c", "#1098ad", "#f08c00", "#6741d9", "#2b8a3e", "#a61e4d", "#1864ab", "#862e9c"];
export function subjectColor(s: string) {
  if (FIXED[s]) return FIXED[s];
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return MORE[h % MORE.length];
}

export type Warn = { kind: "busy" | "exam"; text: string; from: string; to: string };

/** 한 주에 3개 넘게 몰린 주, 시험 기간에 겹치는 것. 오늘 이전 주는 빼고 */
export function warnings(items: CalItem[], exams: Exam[], today: string): Warn[] {
  const out: Warn[] = [];
  const weeks = new Map<string, number>();
  for (const i of items) if (i.day >= weekStart(today)) weeks.set(weekStart(i.day), (weeks.get(weekStart(i.day)) ?? 0) + 1);
  for (const [w, n] of [...weeks].sort()) if (n >= 3) out.push({ kind: "busy", from: w, to: addDays(w, 6), text: `${span(w, addDays(w, 6))} 한 주에 ${n}개가 몰려 있어요` });
  for (const e of exams) {
    if (e.end < today) continue;
    const hit = items.filter((i) => i.day >= e.start && i.day <= e.end);
    if (hit.length) out.push({ kind: "exam", from: e.start, to: e.end, text: `${e.name}(${span(e.start, e.end)})에 ${hit.length}개가 겹쳐요` });
    const before = items.filter((i) => i.day >= addDays(e.start, -7) && i.day < e.start && i.day >= today);
    if (before.length >= 2) out.push({ kind: "exam", from: addDays(e.start, -7), to: addDays(e.start, -1), text: `${e.name} 앞 일주일에 ${before.length}개가 있어요` });
  }
  return out.sort((a, b) => a.from.localeCompare(b.from));
}

/** 이번 주 할 것: 지난 할 일(안 끝남) + 오늘부터 이번 주 일요일까지 */
export const thisWeek = (items: CalItem[], today: string) =>
  items.filter((i) => (i.kind === "task" && i.day < today) || (i.day >= today && i.day <= addDays(weekStart(today), 6))).sort((a, b) => a.day.localeCompare(b.day));
