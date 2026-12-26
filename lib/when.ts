// 날짜·시간을 읽기 쉬운 말로 (서버와 화면 둘 다 쓴다). 시간은 한국 시간 기준 "몇 시"

const WEEK = "일월화수목금토";
/** "12월 28일 (토)" */
export const dayLabel = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일 (${WEEK[new Date(d + "T00:00:00Z").getUTCDay()]})`;
/** "토" */
export const weekday = (d: string) => WEEK[new Date(d + "T00:00:00Z").getUTCDay()];
const half = (h: number) => (h < 12 ? "오전" : h === 24 ? "밤" : "오후");
const clock = (h: number) => (h === 12 || h === 24 ? 12 : h % 12);
/** "오후 2시" */
export const hourLabel = (h: number) => `${half(h)} ${clock(h)}시`;
/** "오후 2~5시", "오전 11시~오후 1시" */
export const hoursLabel = (from: number, to: number) =>
  half(from) === half(to) ? `${half(from)} ${clock(from)}~${clock(to)}시` : `${hourLabel(from)}~${hourLabel(to)}`;
/** "12월 28일 (토) 오후 2~5시" */
export const whenLabel = (day: string, from: number, to: number) => `${dayLabel(day)} ${hoursLabel(from, to)}`;
