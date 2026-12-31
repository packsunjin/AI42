/*
 * 말로 한 숫자를 글의 숫자와 견준다. "구십오 퍼센트", "95프로", "95%"는 같은 값이다.
 */

const SINO: Record<string, number> = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
const TEN: Record<string, number> = { 십: 10, 백: 100, 천: 1000 };
const ONES = ["하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟", "아홉"];
const SHORT = ["한", "두", "세", "네"];
const TENS = ["열", "스물", "서른", "마흔", "쉰", "예순", "일흔", "여든", "아흔"];

/** 구십오 → 95, 삼 점 오 → 3.5 */
function sino(s: string): number {
  const [whole, dot] = s.split("점");
  let [sum, part, n] = [0, 0, 0];
  for (const ch of whole) {
    if (ch in SINO) n = SINO[ch];
    else if (ch === "만") [sum, part, n] = [sum + (part + n || 1) * 10000, 0, 0];
    else [part, n] = [part + (n || 1) * TEN[ch], 0];
  }
  return Number(`${sum + part + n}${dot ? "." + [...dot].map((c) => SINO[c] ?? "").join("") : ""}`);
}
/** 스물다섯 → 25, 세 → 3 */
function native(s: string): number {
  const t = TENS.findIndex((w) => s.startsWith(w) || (w === "스물" && s.startsWith("스무")));
  const rest = t < 0 ? s : s.slice(TENS[t].length);
  const one = ONES.indexOf(rest) + 1 || SHORT.indexOf(rest) + 1;
  return (t + 1) * 10 + one;
}

const UNITS: [RegExp, string][] = [[/퍼센트|(?<=[\d영일이삼사오육칠팔구십백]\s?)프로(?!그램|젝트)/g, "%"], [/섭씨\s?/g, ""], [/도씨/g, "℃"], [/밀리리터/g, "mL"], [/밀리미터|밀리(?=[\s.,]|$)/g, "mm"], [/센티미터|센티/g, "cm"], [/킬로그램|킬로/g, "kg"], [/밀리그램/g, "mg"], [/그램/g, "g"], [/밀리볼트/g, "mV"], [/볼트/g, "V"], [/리터/g, "L"], [/킬로미터/g, "km"], [/미터/g, "m"]];
const COUNT = "%|℃|도|배|점|원|초|분|시간|일|주|개월|월|년|번|회|명|개|가지|마리|그루|장|권|살|mL|mm|cm|kg|mg|km|g|mV|V|L|m";

/** 말로 한 숫자를 아라비아 숫자로 바꾼다 */
export function digits(s: string): string {
  let t = s;
  for (const [re, to] of UNITS) t = t.replace(re, to);
  const nat = `(?:${TENS.join("|")}|스무)?(?:${[...ONES, ...SHORT].join("|")})?`;
  t = t.replace(new RegExp(`(?<![가-힣\\d])(${nat})(?<=[가-힣])\\s?(?=(?:번|명|개(?!월)|시간|배|가지|마리|그루|장|권|살|주)(?![가-힣]*률))`, "g"), (m, w) => (w && native(w) ? String(native(w)) : m));
  return t.replace(new RegExp(`(?<![가-힣\\d])([영공일이삼사오육칠팔구십백천만]+(?:\\s?점\\s?[영공일이삼사오육칠팔구]+)?)\\s?(?=(${COUNT}))`, "g"), (m, w: string, unit: string) => {
    if (!/[십백천만점]/.test(w) && /[가-힣]/.test(unit)) return m; // "사회", "이번"은 숫자가 아니다
    const n = sino(w.replace(/\s/g, ""));
    return Number.isNaN(n) ? m : String(n);
  });
}

export type Num = { value: string; unit: string; text: string };

/** 글에 나온 숫자와 단위 */
export function numbersIn(s: string): Num[] {
  const re = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s?(${COUNT})?`, "g");
  return [...digits(s).matchAll(re)].map((m) => ({ value: String(Number(m[1].replace(/,/g, ""))), unit: m[2] ?? "", text: m[1] + (m[2] ?? "") }));
}
