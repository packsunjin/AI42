/*
 * 내기 전 점검: 자주 틀리는 맞춤법, 띄어쓰기, 말끝 섞임, 글에 안 쓰는 말.
 * 틀린 게 분명한 것만 고른다. 앞뒤 뜻을 봐야 아는 것(로서/로써, 던지/든지, 안되다/안 되다)은 고르지 않는다.
 * 띄어쓰기는 글자리 AI도 본다 (components/Spell.tsx 가 lib/polishClient.ts 의 spacing 을 부른다).
 */
import { blockLines } from "./blocks";
import { headingLines } from "./docView";
import { jong } from "./josa";

export type FixKind = "맞춤법" | "띄어쓰기" | "말끝" | "말투";
export type Fix = {
  id: string; start: number; end: number; from: string; to: string; why: string; kind: FixKind;
  quote: string; // 둘레의 글
  show: [string, string]; // 낱말째 보여 주기: ["달라지는것 같다", "달라지는 것 같다"]
};

type Rule = { re: RegExp; to: string | ((m: RegExpExecArray) => string); why: string; kind: FixKind };

const H = "(?<![가-힣])"; // 낱말이 여기서 시작
const W = "(?=[\\s.,!?)\"'”’]|$)"; // 낱말이 여기서 끝
const r = (src: string, to: Rule["to"], why: string, kind: FixKind = "맞춤법"): Rule => ({ re: new RegExp(src, "g"), to, why, kind });
const L = (ch = "") => jong(ch) === 8; // 받침 ㄹ: 할, 먹을 …
const NL = (ch = "") => jong(ch) === 4 || L(ch); // 받침 ㄴ·ㄹ: 하는, 먹은, 할 …
const ONE = "탈들날단"; // 탈것, 들것, 날것, 단것은 한 낱말

const RULES: Rule[] = [
  // 맞춤법: 늘 틀린 꼴
  r("몇일|몇칠", "며칠", "‘며칠’이 맞아요"),
  r("됬", "됐", "‘됐’이 맞아요 (되었 → 됐)"),
  r("되(요|서|야)(?=[\\s.,!?]|$)", (m) => "돼" + m[1], "‘되어’를 줄이면 ‘돼’예요"),
  r("(?<=안 ?)되(요|서|야|도)(?=[\\s.,!?]|$)", (m) => "돼" + m[1], "‘되어’를 줄이면 ‘돼’예요"),
  r("왠만", "웬만", "‘웬만’이 맞아요"),
  r("웬지", "왠지", "‘왠지’가 맞아요 (왜인지)"),
  r("왠일", "웬일", "‘웬일’이 맞아요"),
  r("금새", "금세", "‘금세’가 맞아요 (금시에)"),
  r("역활", "역할", "‘역할’이 맞아요"),
  r("희안", "희한", "‘희한’이 맞아요"),
  r("설레임", "설렘", "‘설렘’이 맞아요"),
  r("오랫만", "오랜만", "‘오랜만’이 맞아요"),
  r("어의(?=없)", "어이", "‘어이없다’가 맞아요"),
  r("가르키", "가리키", "‘가리키다’가 맞아요"),
  r("(알|걸)맞는", (m) => m[1] + "맞은", "‘알맞다’는 ‘알맞은’이라고 써요"),
  r("(익숙|섭섭|넉넉|깨끗|서슴)치", (m) => m[1] + "지", "‘-하지’가 줄면 ‘-지’예요"),
  r("생각컨대", "생각건대", "‘생각건대’가 맞아요"),
  r("짜집기", "짜깁기", "‘짜깁기’가 맞아요"),
  r("닥달", "닦달", "‘닦달’이 맞아요"),
  r("눈쌀", "눈살", "‘눈살’이 맞아요"),
  r("애띤", "앳된", "‘앳된’이 맞아요"),
  r("뵈요", "봬요", "‘뵈어요’를 줄이면 ‘봬요’예요"),
  r("(일일|틈틈|곰곰|번번|깨끗|따뜻|가까)히", (m) => m[1] + "이", "‘-이’로 끝나는 말이에요"),
  r("(꼼꼼|솔직)이(?=[\\s.,]|$)", (m) => m[1] + "히", "‘-히’로 끝나는 말이에요"),
  r(H + "(많|같)히", (m) => m[1] + "이", "‘-이’로 끝나는 말이에요"),
  r(H + "구지(?= )", "굳이", "‘굳이’가 맞아요"),
  r("([할될줄갈올볼])께(?=[요.!?,\\s]|$)", (m) => m[1] + "게", "‘-ㄹ게’가 맞아요"),
  r("([할될볼])(려고|려면)", (m) => ({ 할: "하", 될: "되", 볼: "보" })[m[1]]! + m[2], "‘-려고’ 앞에 ㄹ을 붙이지 않아요"),
  r(H + "않(하|했|해|한|할|함)", (m) => "안 " + m[1], "‘아니’를 줄이면 ‘안’이에요"),
  // 띄어쓰기
  // 할 수, 하는 것, 할 때: 앞 글자 받침을 본다 (실수, 물때, 날것은 한 낱말)
  r("([가-힣]) ?수 ?(있|없)", (m) => (L(m[1]) && !"실말물일글".includes(m[1]) ? `${m[1]} 수 ${m[2]}` : m[0]), "‘수’는 띄어 써요", "띄어쓰기"),
  r("([가-힣]?)것 ?같(?=[다은아았고지네습])", (m) => `${NL(m[1]) && !ONE.includes(m[1]) ? m[1] + " " : m[1]}것 같`, "‘것 같다’로 띄어 써요", "띄어쓰기"),
  r("([가-힣])것(?=[이을은도만과으들]|[\\s.,]|$)", (m) => (NL(m[1]) && !ONE.includes(m[1]) ? `${m[1]} 것` : m[0]), "‘것’은 띄어 써요", "띄어쓰기"),
  r("([가-힣])때(?=[에는도부까마]|[\\s.,]|$)", (m) => (L(m[1]) && m[1] !== "물" ? `${m[1]} 때` : m[0]), "‘때’는 띄어 써요", "띄어쓰기"),
  r("(\\d ?(?:일|주|주일|달|개월|년|시간|분|초)|한 ?달|일주일|방학|수업|실험|관찰|점심시간)동안", (m) => m[1].replace("한달", "한 달") + " 동안", "‘동안’은 띄어 써요", "띄어쓰기"),
  r(H + "한달(?=[ 간이을은만에도]|$)", "한 달", "‘한 달’로 띄어 써요", "띄어쓰기"),
  r(H + "우리(모둠|반|학교|조|팀|동네|가족|집)(?=[이은을의에과와도는가]|[\\s.,]|$)", (m) => "우리 " + m[1], "‘우리’ 뒤는 띄어 써요", "띄어쓰기"),
  r("수 밖에", "수밖에", "‘밖에’는 붙여 써요", "띄어쓰기"),
  r(H + "안(하|했|해|함|합)(?!무인)", (m) => "안 " + m[1], "‘안’은 띄어 써요", "띄어쓰기"),
  r("(?<=[가-힣]) {2,}(?=[가-힣])", " ", "띄어쓰기가 두 칸이에요", "띄어쓰기"),
  r("(?<=[가-힣]) +(?=[.,!?](?:\\s|$))", "", "문장 부호 앞은 붙여 써요", "띄어쓰기"),
  // 글에 안 쓰는 말
  r(" ?(ㅋ{1,}|ㅎ{2,}|ㅠ+|ㅜ{2,}|ㄹㅇ)(?=[\\s.,!?]|$)", "", "글에는 쓰지 않는 말이에요", "말투"),
  r(H + "(존나|존내|ㅈㄴ)", "매우", "글에 쓰는 말로 바꿔요", "말투"),
  r(H + "쌤(?=[이은을께과도들의\\s.,]|$)", "선생님", "글에 쓰는 말로 바꿔요", "말투"),
  r(H + "레알(?! ?마드리드)" + W, "정말", "글에 쓰는 말로 바꿔요", "말투"),
  // 같은 말을 두 번
  r("(?<![가-힣])([가-힣]{1,6}(?:을|를|이|가|은|는|에|의|도|로|와|과)) \\1(?=[\\s.,]|$)", (m) => m[1], "같은 말이 두 번 있어요"),
];

/* ---------- 말끝 섞임 ---------- */

type End = "da" | "nida" | "yo" | "eum";
const ENDS: [End, RegExp][] = [
  ["nida", /니다$/],
  ["yo", /요$/],
  ["eum", /(음|함|됨|임|짐|봄|옴|줌|김)$/],
  ["da", /다$/],
];
const toneOfWord = (w: string): End | null => ENDS.find(([, re]) => re.test(w))?.[0] ?? null;
const PAST = (ch: string) => jong(ch) === 20; // 받침 ㅆ (했, 있, 갔 …)

/** 마지막 낱말의 말끝만 바꾼다. 모르는 꼴이면 null */
function retone(w: string, to: End): string | null {
  const m = w.match(/^(.*?)(습니다|입니다|합니다|됩니다|어요|이에요|예요|다)$/);
  if (!m) return null;
  const [, stem, end] = m;
  const last = stem.slice(-1);
  // 줄기와 원래 뜻: past(했·있·갔…), none(없), be(이다), do(하다), become(되다)
  let kind: "past" | "none" | "be" | "do" | "become" | null = null;
  let base = stem;
  if (end === "습니다" || end === "어요") kind = last === "없" ? "none" : PAST(last) ? "past" : null;
  else if (end === "입니다" || end === "이에요") (kind = "be");
  else if (end === "예요") (kind = "be");
  else if (end === "합니다") kind = "do";
  else if (end === "됩니다") kind = "become";
  else if (end === "다") {
    if (last === "없") (kind = "none"), (base = stem);
    else if (PAST(last)) (kind = "past"), (base = stem);
    else if (last === "이") (kind = "be"), (base = stem.slice(0, -1));
    else if (last === "한") (kind = "do"), (base = stem.slice(0, -1));
    else if (last === "된") (kind = "become"), (base = stem.slice(0, -1));
  }
  if (!kind) return null;
  const T: Record<typeof kind, Record<"da" | "nida" | "eum", string>> = {
    past: { da: "다", nida: "습니다", eum: "음" },
    none: { da: "다", nida: "습니다", eum: "음" },
    be: { da: "이다", nida: "입니다", eum: "임" },
    do: { da: "한다", nida: "합니다", eum: "함" },
    become: { da: "된다", nida: "됩니다", eum: "됨" },
  };
  if (to === "yo") return null;
  return base + T[kind][to];
}

/** 소제목, 표, 사진 줄을 뺀 글 줄 */
function prose(text: string) {
  const heads = headingLines(text), blocks = blockLines(text);
  const out: { line: string; start: number }[] = [];
  let pos = 0;
  for (const [i, l] of text.split("\n").entries()) {
    if (!heads.has(i) && !blocks.has(i) && /[가-힣]/.test(l)) out.push({ line: l, start: pos });
    pos += l.length + 1;
  }
  return out;
}

/** 고칠 곳 둘레의 글 (보여 주기용) */
export function around(text: string, start: number, end: number) {
  const a = Math.max(text.lastIndexOf("\n", start - 1) + 1, start - 24);
  const b = Math.min(...[text.indexOf("\n", end), end + 24].map((x) => (x < 0 ? text.length : x)));
  return (a > 0 && text[a - 1] !== "\n" ? "…" : "") + text.slice(a, b) + (b < text.length && text[b] !== "\n" ? "…" : "");
}

/** 글자리 AI가 띄어쓰기를 볼 조각: 글 줄을 문장으로 나누고, 긴 문장은 낱말 사이에서 longest 글자 안으로 자른다 */
export function sentencesOf(text: string, longest = 76) {
  const out: { s: string; start: number }[] = [];
  for (const { line, start } of prose(text))
    for (const m of line.matchAll(/\S.*?(?:[.!?]+(?=\s|$)|$)/g)) {
      if (/https?:|@/.test(m[0])) continue;
      let at = start + m.index!, piece = "";
      const flush = () => {
        const s = piece.trimEnd();
        if (/[가-힣]{2}/.test(s)) out.push({ s, start: at });
        at += piece.length;
        piece = "";
      };
      for (const w of m[0].split(/(?<= )/)) {
        if (piece && [...piece + w].length > longest) flush();
        piece += w;
      }
      flush();
    }
  return out;
}

/** 글자리 AI가 고친 문장(ai: 조각 → 고친 것)에서 바뀐 낱말만 고칠 곳으로 */
function aiFixes(text: string, ai: ReadonlyMap<string, string | null>) {
  const out: Omit<Fix, "id" | "quote" | "show">[] = [];
  for (const { s, start } of sentencesOf(text)) {
    const fixed = ai.get(s);
    if (!fixed || fixed === s) continue;
    let a = 0, z = 0;
    while (a < s.length && s[a] === fixed[a]) a++;
    while (z < s.length - a && z < fixed.length - a && s[s.length - 1 - z] === fixed[fixed.length - 1 - z]) z++;
    while (a > 0 && s[a - 1] !== " ") a--;
    let b = s.length - z;
    while (b < s.length && s[b] !== " ") b++;
    out.push({ start: start + a, end: start + b, from: s.slice(a, b), to: fixed.slice(a, fixed.length - (s.length - b)), why: "글자리 AI가 띄어쓰기를 고쳤어요", kind: "띄어쓰기" });
  }
  return out;
}

/** 이 기기에서 "그대로 두기"를 누른 것 */
export const skipKey = (docId: number) => `geuljari-spell:${docId}`;
export function skippedOn(docId: number): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(skipKey(docId)) ?? "[]"));
  } catch {
    return new Set();
  }
}

export function spellFixes(text: string, ignore: ReadonlySet<string> = new Set(), ai: ReadonlyMap<string, string | null> = new Map()): Fix[] {
  const out: Fix[] = [];
  const taken: [number, number][] = [];
  const add = (f: Omit<Fix, "id" | "quote" | "show">) => {
    if (taken.some(([a, b]) => f.start < b && f.end > a)) return;
    const ws = text.slice(0, f.start).search(/\S*$/), we = f.end + text.slice(f.end).search(/\s|$/);
    const tidy = (s: string) => s.replace(/[.,!?]+$/, "");
    taken.push([f.start, f.end]);
    out.push({ ...f, id: "", quote: around(text, f.start, f.end), show: [tidy(text.slice(ws, we)), tidy(text.slice(ws, f.start) + f.to + text.slice(f.end, we))] });
  };
  const lines = prose(text);
  for (const { line, start } of lines) {
    const masked = line.replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+/g, (u) => "\u0000".repeat(u.length)); // 주소는 건드리지 않는다
    for (const rule of RULES) {
      rule.re.lastIndex = 0;
      for (let m = rule.re.exec(masked); m; m = rule.re.exec(masked)) {
        if (!m[0]) {
          rule.re.lastIndex++;
          continue;
        }
        const to = typeof rule.to === "string" ? rule.to : rule.to(m);
        if (to !== m[0]) add({ start: start + m.index, end: start + m.index + m[0].length, from: m[0], to, why: rule.why, kind: rule.kind });
      }
    }
  }
  // 말끝: 대부분과 다른 문장만 바꾼다
  const ends: { tone: End; word: string; at: number }[] = [];
  for (const { line, start } of lines)
    for (const m of line.matchAll(/([가-힣]+)([.!?])(?=\s|$)/g)) {
      const tone = toneOfWord(m[1]);
      if (tone) ends.push({ tone, word: m[1], at: start + m.index! });
    }
  const tally = (t: End) => ends.filter((e) => e.tone === t).length;
  const main = (["da", "nida", "eum"] as const).find((t) => tally(t) >= Math.max(3, ends.length * 0.6));
  if (main)
    for (const e of ends.filter((x) => x.tone !== main)) {
      const next = retone(e.word, main);
      if (next && next !== e.word)
        add({ start: e.at, end: e.at + e.word.length, from: e.word, to: next, why: `다른 문장은 ‘${{ da: "~다", nida: "~니다", eum: "~음·~함" }[main]}’로 끝나요`, kind: "말끝" });
    }
  for (const f of aiFixes(text, ai)) add(f); // 규칙으로 찾은 것과 겹치면 규칙 쪽을 둔다
  // 이름: 무엇을 무엇으로, 같은 것 가운데 몇 번째. 옆 낱말을 고쳐도 "그대로 두기"가 풀리지 않게
  const nth = new Map<string, number>();
  for (const f of out.sort((a, b) => a.start - b.start)) {
    const k = `${f.kind}:${f.from}>${f.to}`;
    nth.set(k, (nth.get(k) ?? -1) + 1);
    f.id = `${k}:${nth.get(k)}`;
  }
  return out.filter((f) => !ignore.has(f.id));
}

/** 고칠 곳을 글 바꾸기로: 같은 앞뒤는 두고 다른 곳만 바꾼다 (쓴 사람 색이 덜 바뀌게) */
export function editsOf(fixes: Fix[]): [number, number, string][] {
  return fixes.map((f) => {
    let a = 0, z = 0;
    while (a < f.from.length && a < f.to.length && f.from[a] === f.to[a]) a++;
    while (z < f.from.length - a && z < f.to.length - a && f.from[f.from.length - 1 - z] === f.to[f.to.length - 1 - z]) z++;
    return [f.start + a, f.end - z, f.to.slice(a, f.to.length - z)];
  });
}

/** 고친 글 */
export const applyFixes = (text: string, fixes: Fix[]) =>
  [...fixes].sort((a, b) => b.start - a.start).reduce((t, f) => (t.slice(f.start, f.end) === f.from ? t.slice(0, f.start) + f.to + t.slice(f.end) : t), text);
