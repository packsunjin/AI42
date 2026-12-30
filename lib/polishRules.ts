// 문장 다듬기 (/docs/N/polish): 세특에서 약한 문장을 규칙으로 찾고, 학생이 쓴 말로 더 단단한 틀을 만든다. AI 없음. 브라우저와 서버가 같이 쓴다. (lib/polish.ts 는 글자리 AI 모델, 다른 것)
import { headingLines } from "./docView";
import { fitJosa, jong } from "./josa";

export type Kind = "end" | "num" | "basis" | "long" | "repeat";
export const KIND_NAME: Record<Kind, string> = { end: "말끝", num: "숫자", basis: "근거", long: "길이", repeat: "반복" };

/** find: 문서에서 바꿀 글 그대로. frame: 바꿀 글 (○○ 는 채울 자리) */
export type Weak = { id: string; head: string; text: string; find: string; frame: string; kinds: Kind[]; why: string[] };
export type Stage = { name: string; ok: boolean };

export const BLANK = "○○";
export const MAX_LEN = 80;

type Sent = { text: string; at: number; line: number; head: string };

/** 소제목이 아닌 줄을 문장으로 나눈다. at: 문서에서 문장이 시작하는 자리 */
export function sentencesOf(doc: string): Sent[] {
  const lines = doc.split("\n");
  const heads = headingLines(doc);
  const out: Sent[] = [];
  let p = 0;
  let head = "";
  lines.forEach((l, i) => {
    const start = p;
    p += l.length + 1;
    if (heads.has(i)) return void (head = l.trim().replace(/^#{1,3}\s/, ""));
    const lead = l.match(/^\s*(?:[-*•·]\s+|\d{1,2}[.)]\s+|[①-⑳]\s*)?/)![0].length;
    for (const m of l.slice(lead).matchAll(/[^.!?。]+(?:[.!?。]+["”’)]*|$)/g)) {
      const raw = m[0];
      const t = raw.trim();
      if (t.replace(/\s/g, "").length < 8 || /^[(（[]?\s*(예|예시)\s*[:)]/.test(t) || /[_○]{2}/.test(t)) continue;
      out.push({ text: t, at: start + lead + m.index! + raw.indexOf(t), line: i, head });
    }
  });
  return out;
}

const body = (s: string) => s.replace(/[.!?。]+["”’)]*$/, "").trim();
const close = (s: string) => (/[.!?。]$/.test(s) ? s : s + ".");

const LEARN = /^(.*?)\s*(알게 되었다|알게 됐다|알 수 있었다|알 수 있게 되었다|배웠다|배울 수 있었다)$/;
const FEEL = /^(.*?)\s*(흥미로웠다|재미있었다|재밌었다|신기했다|인상 깊었다|인상적이었다|놀라웠다|즐거웠다)$/;
const GOOD = /^(.*?)\s*(좋았다|뿌듯했다|유익했다|보람찼다|보람있었다|보람이 있었다|의미 있었다)$/;
const THINK = /^(.*?)\s*(느꼈다|느낄 수 있었다|생각했다|생각하였다|생각이 들었다)$/;
const EMPTY = /^(많은 것을|여러 가지를|많이|새로운 것을|많은 점을|정말|너무|매우|아주|참|진짜|이번 활동을 통해|이번 활동이|활동이|이 활동이|.{0,1})$/;

const COMPARE = /(많아|많았|많다|많이|적었|적어|적다|늘어|줄어|높았|높아|높다|낮았|낮아|낮다|커졌|커지|작아|증가|감소|빨라|느려|길어|짧아|차이가|더 (크|작|많|적|높|낮|빠|느|길|짧))/;
const NUM = /\d|[일이삼사오육칠팔구십백천만]\s?(번|회|명|개|배|퍼센트|도)|한 번|두 번|세 번|절반/;
const CLAIM = /(중요하다|중요한 것이다|필요하다|해야 한다|때문이다|것이다|분명하다|틀림없다|효과적이다|확실하다|당연하다)$/;
const BASIS = /(결과|자료|논문|기사|통계|그래프|따르면|인터뷰|설문|관찰|측정|출처|기록|에서 보듯|\d)/; // "실험", "보고서" 같은 주제 말만으로는 근거가 아니다

/** 조사(이/가/은/는/을/를/도)를 뗀 이름씨 */
const noun = (s: string) =>
  s.trim().replace(/(\s+(정말|너무|매우|아주|참|진짜|무척|굉장히|특히|가장|제일))+$/, "").replace(/(이|가|은|는|을|를|도)$/, "").trim();

function fixEnd(s: string): string | null {
  let m = s.match(LEARN);
  if (m) {
    if (EMPTY.test(m[1].trim())) return `${BLANK}을 통해 ${BLANK}라는 점을 확인하였고, 이를 바탕으로 ${BLANK}을 더 탐구하고자 한다`;
    return `${m[1].trim()} ${BLANK}을 통해 확인하였고, 이를 바탕으로 ${BLANK}을 더 탐구하고자 한다`;
  }
  m = s.match(FEEL);
  if (m) {
    const n = noun(m[1]);
    if (EMPTY.test(n)) return `${BLANK} 과정에서 ${BLANK}에 흥미를 느껴 ${BLANK}을 직접 찾아보았고, ${BLANK}라는 점을 확인하였다`;
    return `${n}에 흥미를 느껴 ${BLANK}을 직접 찾아보았고, ${BLANK}라는 점을 확인하였다`;
  }
  m = s.match(GOOD);
  if (m) {
    const n = noun(m[1]);
    if (EMPTY.test(n)) return `${BLANK}을 맡아 ${BLANK}을 해내며 ${BLANK} 능력을 길렀고, 이를 ${BLANK}에 활용하고자 한다`;
    return `${n}${fitJosa(n, "을 통해")} ${BLANK} 능력을 길렀고, 이를 ${BLANK}에 활용하고자 한다`;
  }
  m = s.match(THINK);
  if (m) {
    if (EMPTY.test(m[1].trim())) return `${BLANK}을 보고 ${BLANK}라고 판단하였으며, 그 근거는 ${BLANK}이다`;
    if (/(느꼈다|느낄 수 있었다)$/.test(s)) return `${m[1].trim()} 깨달았고, 이후 ${BLANK}에 이를 적용해 보았다`;
    return `${m[1].trim()} 판단하였으며, 그 근거는 ${BLANK}이다`;
  }
  return null;
}

/** 말끝을 "~고"로 이어지게: 측정하였다 → 측정하였고, 한다 → 하고 */
function toLink(s: string): string | null {
  if (!s.endsWith("다")) return null;
  if (s.endsWith("는다")) return s.slice(0, -2) + "고";
  const c = s.at(-2) ?? "";
  if (jong(c) === 4) return s.slice(0, -2) + String.fromCharCode(c.charCodeAt(0) - 4) + "고";
  return s.slice(0, -1) + "고";
}

/** 이어진 말에서 한 문장 끝으로: 측정했고 → 측정했다, 하며 → 하였다, 높지만 → 높다. 하지만 */
function cutAt(w: string): [string, string] | null {
  const ss = (x: string) => jong(x.at(-1)) === 20; // 받침 ㅆ
  let m;
  if ((m = w.match(/^(.+?)(고|으며|며)$/)) && ss(m[1])) return [m[1] + "다.", ""];
  if ((m = w.match(/^(.*하)(고|며)$/))) return [m[1] + "였다.", ""];
  if ((m = w.match(/^(.+)(는데|은데)$/)) && (ss(m[1]) || m[2] === "은데")) return [m[1] + "다.", "그런데 "];
  if ((m = w.match(/^(.+)지만$/))) return [m[1] + "다.", "하지만 "];
  return null;
}

/** 긴 문장을 가운데쯤에서 둘로 */
export function split(s: string): [string, string] | null {
  const words = [...s.matchAll(/\S+/g)];
  let best: [string, string] | null = null;
  let gap = Infinity;
  for (const w of words.slice(0, -1)) {
    const raw = w[0].replace(/,$/, "");
    const cut = cutAt(raw);
    if (!cut) continue;
    const left = s.slice(0, w.index) + cut[0];
    const right = cut[1] + s.slice(w.index! + w[0].length).trim();
    if (left.length < 15 || right.length < 15) continue;
    const g = Math.abs(left.length - s.length / 2);
    if (g < gap) (gap = g), (best = [left, right]);
  }
  return best;
}

const tail = (s: string) => body(s).replace(/\s/g, "").slice(-3);

/** 문장 하나 살펴보기. prev: 같은 줄 바로 앞 문장 */
export function judge(s: string, prev?: string): { kinds: Kind[]; why: string[] } {
  const b = body(s);
  const kinds: Kind[] = [];
  const why: string[] = [];
  if (LEARN.test(b) || FEEL.test(b) || GOOD.test(b) || THINK.test(b)) kinds.push("end"), why.push("말끝이 흐려요. 무엇을 어떻게 확인했는지 써요");
  if (COMPARE.test(b) && !NUM.test(b)) kinds.push("num"), why.push("늘고 줄었다는데 숫자가 없어요");
  if ((CLAIM.test(b) || /때문/.test(b)) && !BASIS.test(b)) kinds.push("basis"), why.push("주장만 있고 근거가 없어요");
  if (s.length > MAX_LEN) kinds.push("long"), why.push(`${s.length}자예요. ${MAX_LEN}자 안으로 나눠요`);
  if (prev && !kinds.includes("end") && body(prev).length > 4 && tail(prev) === tail(s) && /다$/.test(body(prev))) kinds.push("repeat"), why.push(`앞 문장과 같은 "${tail(s)}"로 끝나요`);
  return { kinds, why };
}

/** 고친 틀. 학생이 쓴 말을 그대로 두고 앞뒤만 바꾼다 */
export function reframe(s: string, kinds: Kind[], prev?: string): string {
  let parts = [body(s)];
  if (kinds.includes("long"))
    for (let k = 0; k < 3; k++) {
      const i = parts.findIndex((p) => p.length > MAX_LEN);
      const two = i < 0 ? null : split(parts[i]);
      if (!two) break;
      parts.splice(i, 1, body(two[0]), two[1]);
    }
  const last = parts.length - 1;
  if (kinds.includes("end")) parts[last] = fixEnd(parts[last]) ?? parts[last];
  if (kinds.includes("basis")) parts[0] = `${BLANK} 결과에 따르면, ${parts[0]}`;
  if (kinds.includes("num")) {
    const i = Math.max(0, parts.findIndex((p) => COMPARE.test(p)));
    parts[i] = `${parts[i]}(${BLANK}일 때 ${BLANK}, ${BLANK}일 때 ${BLANK})`;
  }
  let out = parts.map(close).join(" ");
  if (kinds.includes("repeat") && prev) {
    const link = toLink(body(prev));
    out = link ? `${link}, ${out}` : `${close(body(prev))} ${out}`;
  }
  return out;
}

const STAGES: [string, RegExp][] = [
  ["동기", /계기|궁금|의문|관심을 (가지|갖)|호기심|동기|알아보고 싶|탐구하고 싶/],
  ["과정", /실험|측정|조사|분석|설계|비교|관찰|인터뷰|설문|자료를 찾|정리하/],
  ["배운 점", /배운|배웠|깨달|알게|이해하|느꼈|확인하였|확인했|알 수 있/],
  ["후속 탐구", /후속|더 (알아|탐구|조사|공부)|다음에는|앞으로|심화|하고자 한다|할 계획|해 보고 싶/],
  ["진로", /진로|장래|꿈|희망|전공|학과|되고 싶|직업/],
];

/** 세특 흐름: 동기, 과정, 배운 점, 후속 탐구, 진로가 글에 있나 */
export const stagesOf = (doc: string): Stage[] => STAGES.map(([name, re]) => ({ name, ok: re.test(doc) }));

/** 약한 문장 목록과 전체 문장 수 */
export function polishOf(doc: string): { weak: Weak[]; total: number } {
  const ss = sentencesOf(doc);
  const weak: Weak[] = [];
  ss.forEach((s, i) => {
    const p = ss[i - 1]?.line === s.line ? ss[i - 1] : undefined;
    const { kinds, why } = judge(s.text, p?.text);
    if (!kinds.length) return;
    const find = kinds.includes("repeat") && p ? doc.slice(p.at, s.at + s.text.length) : s.text;
    const frame = reframe(s.text, kinds, p?.text);
    weak.push({ id: `${s.at}:${s.text}`, head: s.head, text: s.text, find, frame, kinds, why });
  });
  return { weak, total: ss.length };
}
