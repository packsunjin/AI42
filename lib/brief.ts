import { jong } from "./josa";
import { parse, toSentence } from "./tone";

/*
 * 보고서 문장을 발표에 맞게 바꾼다. 화면에는 짧은 말로(brief), 대본에는 말하는 투로(speak).
 * 뜻이 바뀌지 않게 문장에 있는 말만 쓰고, 자신 없으면 그대로 둔다. 학생이 보고 고친다.
 */

/** 글 → 문장들. 3.5 나 (2023) 에서는 끊지 않는다 */
export const sentencesOf = (text: string) => text.split(/(?<=[^\d\s][.!?。]|\d\)[.])\s+|\n+/).map((s) => s.trim()).filter((s) => /[가-힣A-Za-z]/.test(s));

/** 글자 폭: 한글 1, 영문과 숫자 0.55 */
export const wide = (s: string) => [...s].reduce((n, ch) => n + (/[\u1100-\u11ff\u2e80-\ud7ff\uf900-\uffdf]/.test(ch) ? 1 : ch === " " ? 0.35 : 0.58), 0);

const OPEN = /^(그래서|따라서|그러므로|그러니까|또한|또|그리고|그런데|이처럼|이를 통해|이 (?:실험|탐구|활동|결과|과정)[을를]? 통해|즉|결국|특히|먼저|우선|첫째|둘째|셋째|마지막으로|다음으로|이에|한편|실제로|이때|그 결과|이로써)[,\s]+/;
/** 끝에 붙은 출처: (이가현, 2023), [1] */
const CITE = /\s*(?:\((?:[^()]*\d{4}[^()]*|출처[^()]*)\)|\[\d+(?:,\s*\d+)*\])(?=\s*[.!?]?$)/;

/** 지난 일의 이름씨꼴을 지금 꼴로. 화면에는 "낮아졌음"보다 "낮아짐"이 읽기 쉽다 */
function short(s: string): string {
  const m = s.match(/^(.*)([가-힣])음$/);
  if (!m || jong(m[2]) !== 20) return s;
  const [, head, ch] = m;
  if (/[있]$/.test(ch) || ch === "겠") return s;
  const code = ch.charCodeAt(0) - 0xac00 - 20; // 받침 ㅆ을 뺀 글자
  const at = (c: number) => String.fromCharCode(0xac00 + c);
  if ((ch === "았" || ch === "었") && head) {
    const p = head[head.length - 1];
    if (/만들$/.test(head)) return head.slice(0, -1) + "듦";
    if (/[줄늘걸들열만풀팔벌얼]$/.test(p) || (jong(p) === 8 && p !== "싫")) return s; // 줄었음, 만들었음
    if (jong(p) > 0) return head + "음"; // 담았음 → 담음
    return head.slice(0, -1) + String.fromCharCode(p.charCodeAt(0) + 16); // 주었음 → 줌, 이었음 → 임
  }
  if (ch === "랐" || ch === "렀") {
    if (/(자|놀|바)$/.test(head)) return head + "람";
    const p = head[head.length - 1] ?? "";
    return (jong(p) === 8 && p !== "들" ? head.slice(0, -1) + String.fromCharCode(p.charCodeAt(0) - 8) : head) + "름"; // 달랐음 → 다름
  }
  const v = Math.floor((code % 588) / 28);
  const swap: Record<number, number> = { 6: 20, 9: 8, 14: 13, 10: 11 }; // ㅕ→ㅣ ㅘ→ㅗ ㅝ→ㅜ ㅙ→ㅚ
  const base = v === 4 ? (/[썼컸껐떴펐]/.test(ch) ? 18 : 4) : (swap[v] ?? v); // 썼 → 씀
  return head + at(code + (base - v) * 28 + 16);
}

/** 문장 하나를 이름씨로 끝맺는다: "물이 빠져나갔다." → "물이 빠져나감" */
export function clip(sentence: string): string {
  let s = sentence.trim().replace(CITE, "").replace(/[.!]+$/, "").trim();
  if (/\?$/.test(s)) return s;
  // 알 수 있었다, 확인했다: 무엇을 알았는지만 남긴다
  const knew = s.match(/^(.+?)(다는|라는|는|은) (?:것|점|사실)[을도이] (?:알 수 있(?:었)?다|알(?:게 되|게 됐|아냈|았)[가-힣]*다|확인(?:했|하였|할 수 있었|됐|되었)다|깨달았다|밝혀졌다|드러났다)$/);
  if (knew) s = knew[2] === "다는" || knew[2] === "라는" ? knew[1] + (knew[2] === "다는" ? "다" : "이다") : clipNoun(knew[1], knew[2]);
  if (!/다$/.test(s)) return s;
  return short(toSentence(s, "eum").replace(/\.$/, ""));
}
/** "물이 빠져나가" + 는 → "물이 빠져나감" */
const clipNoun = (stem: string, end: string) => {
  const last = stem[stem.length - 1];
  return end === "는" && jong(last) === 0 ? stem.slice(0, -1) + String.fromCharCode(last.charCodeAt(0) + 16) : stem + "음";
};

/** 까닭을 잇는 말 앞까지: "농도가 높아져서" → "농도가 높아짐" */
function because(head: string): string | null {
  const m = head.match(/^(.*[가-힣])(?:기 때문에|(?<=[했았었였됐겠있없])기에|(?<=[했았었였됐있없])으므로|으므로|므로)$/);
  if (m) {
    const p = parse(m[1] + "다");
    return p.kind === "clause" ? clip(m[1] + "다") : null;
  }
  if (!/(?:[아어여해]|[가-힣])서$/.test(head) || /(?:에|로|면|이|라|고)서$/.test(head)) return null;
  const s = toSentence(head, "eum").replace(/\.$/, "");
  return /[가-힣]$/.test(s) && jong(s[s.length - 1]) === 16 && !/그렇게/.test(s) ? short(s) : null;
}

/** 이어진 문장의 앞부분: "콩을 담갔고" → "콩을 담금", "값이 작지만" → "값이 작음" */
function before(head: string): string | null {
  const m = head.match(/^(.*?[가-힣])(고|으며|며|지만|으나|다가)$/);
  if (!m || /[아어여]$/.test(m[1]) || wide(m[1]) < 7) return null;
  return clip(m[1] + "다");
}

/** 화면에 띄울 짧은 말. 길면 둘로 나눈다 */
export function brief(sentence: string, max = 30): string[] {
  let s = sentence.trim().replace(CITE, "").replace(/[.!]+$/, "").trim();
  for (let i = 0; i < 2; i++) s = s.replace(OPEN, "");
  if (/\?$/.test(s)) return [s];
  const whole = clip(s);
  if (wide(whole) <= max) return [whole];
  // 까닭 → 결과, 앞일 / 뒷일. 가운데에 가까운 곳에서 나눈다
  const cuts = [...s.matchAll(/(?<=[가-힣]),?\s+/g)]
    .map((m) => ({ a: s.slice(0, m.index).replace(/,$/, ""), b: s.slice(m.index! + m[0].length).replace(OPEN, "") }))
    .filter((c) => wide(c.a) >= 8 && wide(c.b) >= 8)
    .sort((x, y) => Math.abs(wide(x.a) - wide(x.b)) - Math.abs(wide(y.a) - wide(y.b)));
  for (const c of cuts) {
    const why = because(c.a);
    if (why && wide(why) <= max + 6) return [`${why} → ${clip(c.b)}`];
    const first = before(c.a);
    if (first) return [first, ...brief(c.b, max)].slice(0, 3);
  }
  return [whole];
}

/** 대본: 말하는 투로. "바꾼 것: 농도" → "바꾼 것은 농도입니다." */
export function speak(sentence: string): string {
  let s = sentence.trim().replace(CITE, "").replace(/→/g, "에서 ").trim();
  if (!/[.!?]$/.test(s)) s = s.replace(/^([^:]{1,14}):\s*(.+)$/, (_, a: string, b: string) => `${a}${jong(a[a.length - 1]) > 0 ? "은" : "는"} ${b}`);
  if (/\?$/.test(s)) return s;
  return toSentence(s, "nida", "{}이다");
}

/** 말하는 데 걸리는 시간(초). 발표할 때는 1분에 300자쯤 말한다 */
export const secondsOf = (script: string) => Math.round(script.replace(/[\s.,!?'"“”‘’()]/g, "").length / 5);
