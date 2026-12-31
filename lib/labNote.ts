// 실험 일지 (화면과 서버가 같이 쓴다. 순수 함수). 한 줄 메모, 수치(값+단위), 사진 → 결과 칸에 넣을 표 글.
import { photoText, tableText } from "./blocks";

export type LabNote = { id: number; at: string; memo: string; value: string; unit: string; photo: string; by: string; trials?: string }; // trials: 3번 재기 "1.2,1.4,1.3" (value 는 평균)

/** 적은 때: "2026-12-30 14:05" (이 기기 시각) */
export function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const AT = /^\d{4}-\d\d-\d\d \d\d:\d\d$/;

/** 목록에 보일 때: 오늘이면 "14:05", 아니면 "12.30 14:05" */
export function when(at: string, today = stamp().slice(0, 10)): string {
  return at.slice(0, 10) === today ? at.slice(11) : `${Number(at.slice(5, 7))}.${Number(at.slice(8, 10))} ${at.slice(11)}`;
}

/** "23.5 ℃" 처럼 한 칸에 같이 적으면 값과 단위로 나눈다 */
export function splitValue(v: string, unit: string): [string, string] {
  const t = v.trim();
  const m = t.match(/^([-+]?\d+(?:[.,]\d+)?)\s*(\S.*)?$/);
  if (m && !unit.trim()) return [m[1].replace(",", "."), (m[2] ?? "").trim()];
  return [t, unit.trim()];
}

/** 일지 → 결과 칸에 넣을 글: 표 하나 (날짜가 하루면 시각만, 단위가 하나면 칸 이름에) + 사진 줄 */
export function labTable(notes: LabNote[], title = "실험 일지"): string {
  const list = [...notes].sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id);
  if (!list.length) return "";
  const oneDay = new Set(list.map((n) => n.at.slice(0, 10))).size === 1;
  const units = new Set(list.filter((n) => n.value).map((n) => n.unit));
  const one = units.size === 1 ? [...units][0] : null;
  const withValue = list.some((n) => n.value);
  const k = Math.max(0, ...list.map((n) => (n.trials ? n.trials.split(",").length : 0))); // 여러 번 잰 줄이 있으면 1회, 2회 … 칸과 평균
  const vHead = k ? "평균" : "값";
  const head = [oneDay ? "시각" : "때", "메모", ...Array.from({ length: k }, (_, i) => `${i + 1}회`), ...(withValue ? [one ? `${vHead}(${one})` : vHead] : [])];
  const rows = list.map((n) => [
    oneDay ? n.at.slice(11) : `${Number(n.at.slice(5, 7))}.${Number(n.at.slice(8, 10))} ${n.at.slice(11)}`,
    n.memo.replace(/[\t\n]+/g, " ") || (n.photo ? "사진" : ""),
    ...Array.from({ length: k }, (_, i) => (n.trials ? n.trials.split(",")[i] ?? "" : "")),
    ...(withValue ? [one !== null ? n.value : [n.value, n.unit].filter(Boolean).join(" ")] : []),
  ]);
  const line = one !== null && list.filter((n) => /^[-+]?\d+(\.\d+)?$/.test(n.value)).length >= 3; // 수치가 셋 넘게 쌓이면 꺾은선도
  const pics = list.filter((n) => n.photo).map((n) => photoText(n.photo, [when(n.at, oneDay ? n.at.slice(0, 10) : ""), n.memo].filter(Boolean).join(" ")));
  return [tableText({ title: oneDay ? `${title} (${Number(list[0].at.slice(5, 7))}월 ${Number(list[0].at.slice(8, 10))}일)` : title, rows: [head, ...rows], charts: line ? [{ kind: "꺾은선", cols: [], title: "" }] : [] }), ...pics].join("\n");
}
