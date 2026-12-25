/*
 * 채점 기준표. 선생님이 준 수행평가 안내문이나 채점 기준표를 붙여 넣으면 기준마다 나눈다.
 * 잴 수 있는 것(분량, 출처 수, 표·그래프·사진)은 글에서 세고, 들어가야 할 내용(동기, 한계, 후속 탐구 …)은
 * 글에 있는지 본다. 없으면 빈 곳 찾기가 물어본다(lib/gaps.ts 의 need). 못 재는 기준은 직접 체크한다.
 */
import { blocksOf, type Table } from "./blocks";
import { headingLines, sections } from "./docView";
import { countText } from "./neis";
import { NEED, type Need } from "./standards";

export type What = "출처" | "표" | "그래프" | "사진" | "시각";
export type Test =
  | { t: "len"; min: number; max: number; unit: "자" | "바이트"; bare: boolean }
  | { t: "count"; what: What; min: number }
  | { t: "need"; id: string }
  | { t: "spell" }
  | { t: "pages"; text: string };
export type Item = { text: string; points: number; tests: Test[] };
export type Rubric = { items: Item[]; due: string | null };

/* ---------- 기준표에만 있는 "꼭 들어갈 것" (나머지는 lib/standards.ts 의 NEED) ---------- */

const MORE = {
  motive: {
    id: "motive",
    has: /동기|계기|궁금|관심을 (갖|가지)|관심이 (생|있|많)|(고른|선택한|정한) (이유|까닭)|(골랐|선택했|정했)다/,
    why: "왜 이 주제를 골랐는지 없어요",
    ask: "이 주제는 왜 골랐어?",
    hint: "예: 급식에서 남는 음식을 보고 궁금해졌어",
    where: /동기|계기|주제|시작|궁금/,
    title: /동기|계기/,
    frame: "{}을/를 보고 이 주제를 골랐다",
  },
  hypothesis: {
    id: "hypothesis",
    has: /가설|예상(했|한|하였|과|대로)|(일|할|될|클|작을|높을|낮을|빠를|느릴|많을|적을) 것(이다|이라고|으로)|(라고|다고) 생각했/,
    why: "하기 전에 무엇을 예상했는지 없어요",
    ask: "하기 전에 결과를 어떻게 예상했어?",
    hint: "예: 소금물이 진할수록 싹이 늦게 틀 거라고 생각했어",
    where: /가설|예상|방법|동기|궁금/,
    title: /가설|예상/,
    frame: "{}을/를 예상했다",
  },
  control: {
    id: "control",
    has: /변인|통제|(같게|똑같이|일정하게|동일하게) (두|하|맞추|맞춰|유지)|조건을 (같|맞|동일)/,
    why: "같게 둔 조건이 없어요",
    ask: "실험할 때 똑같이 맞춘 건 뭐야?",
    hint: "예: 물 양 50mL, 온도 25도",
    where: /방법|과정|변인|조건/,
    title: /변인/,
    frame: "{}을/를 같게 두었다",
  },
  improve: {
    id: "improve",
    has: /개선|보완|(다시|다음에) (한다면|하면|할 때)|바꾼다면|고친다면|더 정확하게/,
    why: "다시 한다면 고칠 점이 없어요",
    ask: "다시 한다면 뭘 바꿀 거야?",
    hint: "예: 온도계를 하나 더 써서 물 온도를 맞출 거야",
    where: /한계|개선|보완|결론|느낀|해석/,
    title: /개선|보완/,
    frame: "다시 한다면 {}을/를 바꿀 것이다",
  },
  ai: {
    id: "ai",
    has: /(AI|인공지능|챗GPT|챗지피티|ChatGPT|제미나이|Gemini|클로드|Claude|뤼튼|생성형)[^.\n]{0,40}(활용|사용|썼|쓰지|도움|참고|않았)/,
    why: "AI를 어디에 썼는지 안 밝혔어요",
    ask: "AI는 어디에 썼어? 안 썼으면 안 썼다고",
    hint: "예: 자료 찾기랑 맞춤법 확인에 챗GPT를 썼어",
    where: /AI|참고|출처/,
    title: /AI 활용/,
    frame: "{}에 생성형 AI를 활용했다",
  },
} satisfies Record<string, Need>;

const NEEDS: Record<string, Need> = { ...NEED, ...MORE };

/** 기준에 이런 말이 있으면 글에 그 내용이 있어야 한다 */
const WANTS: [RegExp, string][] = [
  [/동기|계기|(선정|선택|고른) ?(이유|까닭)|주제를? (선정|선택)|왜 .{0,6}(골랐|선택|정했)/, "motive"],
  [/교과|수업|단원|성취 ?기준|배운 ?(개념|내용|지식)|교과서/, "class"],
  [/탐구 ?(질문|문제)|문제 ?(제기|인식)|질문을? (세우|만들|정하)/, "question"],
  [/가설|예상/, "hypothesis"],
  [/변인|통제/, "control"],
  [/반복|\d\s?회 이상|여러 ?번/, "repeat"],
  [/역할 ?(분담|나누|배분)|분담|협력|협업|협동/, "who"],
  [/(본인|자신|스스로|개인)[^.\n]{0,8}(역할|기여|한 일|참여)|기여도/, "me"],
  [/정량|측정값|수치|(숫자|수량)로/, "number"],
  [/한계|오차|아쉬운 ?점/, "limit"],
  [/개선|보완/, "improve"],
  [/후속|심화|확장|더 알아|추가 ?탐구|발전 ?방향/, "next"],
  [/느낀 ?점|배운 ?점|알게 된|성찰|소감|깨달|성장|변화/, "change"],
  [/출처|참고 ?(문헌|자료)|인용/, "source"],
  [/(AI|인공지능|챗GPT|챗봇|생성형)[^\n]{0,16}(활용|사용|밝|표시|명시|기록|적)/, "ai"],
  [/질의 ?응답|예상 ?질문|질문에 (답|대답)|청중[^\n]{0,6}질문/, "qna"],
];

/* ---------- 읽기 ---------- */

const NUM: Record<string, number> = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5 };
const num = (s: string) => NUM[s] ?? Number(s.replace(/,/g, ""));
const BULLET = /^\s*(?:[-•·*○●◦▪■□◆◇※▶▷☞✔✓]+|\(?\d{1,2}[.)]|[①-⑳]|[가-하][.)]|\[\d{1,2}\])\s*/;
const HEAD = /^(평가 ?(요소|항목|영역|내용|기준|관점)|채점 ?기준|배점|점수|수준|등급|상|중|하|비고|세부 ?(기준|내용)|성취 ?기준)$/;
const LEVEL = /^(최상|상|중상|중|중하|하|최하|매우 ?우수|우수|보통|미흡|[A-E])\s*(?:등급|수준)?\s*(?=[(:\[｜]|\d{1,3}\s?점)/;
const INFO = /^(주제|제목|과목|대상|일시|기간|제출 ?(방법|장소|일|기한|처)?|마감|방법|유의 ?사항|평가 ?(방법|시기|일시|일)|비고|참고)\s*[:：]/;
const CRIT = /(는가|했는가|인가|있는가|었는가|였는가|함|음|하기|할 것|해야|하시오|포함|제시|밝|작성|설명|분석|해석|정리|활용|구성|연결|표현|논리|타당|적절|정확|구체|창의|충실|성실|참여|협력|태도|이상|이내)/;
const POINTS = /\(?\s?(\d{1,3})\s?점\s?\)?/g;

const LEN_RANGE = /(\d[\d,]{1,6})\s?(?:자|글자|바이트|byte)?\s?[~∼〜-]\s?(\d[\d,]{1,6})\s?(자|글자|바이트|byte)/i;
const LEN_ONE = /(\d[\d,]{1,6})\s?(자|글자|바이트|byte)(?![가-힣])\s?(이상|넘게|초과|이내|이하|미만|내외|안팎|정도|까지)?/i;
const PAGES = /A4\s?(?:용지\s?)?(?:기준\s?)?(\d{1,2})\s?(?:쪽|장|매|페이지|면)\s?(이상|이내|이하|내외|안팎)?/i;
const NOUN = "(?<![가-힣])(출처|참고 ?문헌|참고 ?자료|자료|문헌|논문|기사|도서|서적|책|표|그래프|도표|그림|사진|이미지|시각 ?자료)";
const COUNT = new RegExp(NOUN + "[^\\n.]{0,14}?(\\d{1,2}|한|하나|두|둘|세|셋|네|넷|다섯)\\s?(?:개|가지|건|종|권|편|곳|장)?\\s?(?:이상|넘게|넘는|초과|씩)", "g");
const VISUAL = /(?<![가-힣])(표|그래프|도표|시각 ?자료)(나|이나|와|과|및|·|,|\/)?\s?(그래프|표|도표)?\s?(?:로|를|을|에|으로)?\s?(?:나타|제시|포함|작성|활용|정리|표현|시각화|넣)/;

const whatOf = (w: string): What =>
  /출처|참고|자료|문헌|논문|기사|도서|서적|책/.test(w) && !/시각/.test(w) ? "출처" : w === "표" ? "표" : /그래프|도표/.test(w) ? "그래프" : /시각/.test(w) ? "시각" : "사진";

function testsOf(s: string): Test[] {
  const out: Test[] = [];
  const r = s.match(LEN_RANGE);
  const o = r ? null : s.match(LEN_ONE);
  const bare = /공백\s?(제외|빼고|미포함|없이)/.test(s);
  if (r) {
    const unit = /바이트|byte/i.test(r[3]) ? "바이트" : "자";
    out.push({ t: "len", min: num(r[1]), max: num(r[2]), unit, bare });
  } else if (o && num(o[1]) >= 50) {
    const n = num(o[1]), unit = /바이트|byte/i.test(o[2]) ? "바이트" : "자";
    const q = o[3] ?? "";
    out.push(/이상|넘게|초과/.test(q) ? { t: "len", min: n, max: Infinity, unit, bare } : /이내|이하|미만|까지/.test(q) ? { t: "len", min: 0, max: n, unit, bare } : { t: "len", min: Math.round(n * 0.9), max: Math.round(n * 1.1), unit, bare });
  }
  const p = s.match(PAGES);
  if (p) out.push({ t: "pages", text: p[0].trim() });
  const counted = new Set<What>();
  for (const m of s.matchAll(COUNT)) {
    const w = whatOf(m[1].replace(/\s/g, ""));
    if (counted.has(w)) continue;
    counted.add(w);
    out.push({ t: "count", what: w, min: num(m[2]) });
  }
  const v = s.match(VISUAL);
  if (v) {
    const a = whatOf(v[1].replace(/\s/g, "")), b = v[3] ? whatOf(v[3]) : null;
    if (b && /나|\//.test(v[2] ?? "")) counted.size || out.push({ t: "count", what: "시각", min: 1 });
    else for (const w of b ? [a, b] : [a]) if (!counted.has(w)) out.push({ t: "count", what: w, min: 1 });
  }
  for (const [re, id] of WANTS) if (re.test(s) && !(id === "source" && counted.has("출처"))) out.push({ t: "need", id });
  if (/맞춤법|어법|문법|띄어쓰기|오탈자|오타|표기법/.test(s)) out.push({ t: "spell" });
  return out;
}

/** "6월 14일(금)까지" → "2027-06-14". 60일보다 더 지난 날이면 다음 해로 본다 */
export function dueOf(line: string, today = new Date()): string | null {
  if (!/까지|제출|마감|기한/.test(line)) return null;
  const m = line.match(/(?:(\d{4})\s?년\s?)?(\d{1,2})\s?월\s?(\d{1,2})\s?일/) ?? line.match(/(?<![\d.])()(\d{1,2})\s?[./]\s?(\d{1,2})\.?\s?(?:\([월화수목금토일]\))?\s?(?:까지|제출|마감)/);
  if (!m) return null;
  const mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  let y = m[1] ? +m[1] : today.getFullYear();
  if (!m[1] && new Date(y, mo - 1, d).getTime() < today.getTime() - 60 * 864e5) y++;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseRubric(raw: string, today = new Date()): Rubric {
  const items: Item[] = [];
  let due: string | null = null;
  let head = ""; // 바로 앞의 짧은 평가 요소 이름. 다음 줄이 수준(상·중·하) 줄이면 그 앞에 붙인다
  let level = false; // 바로 앞이 수준 줄이었으면 다음 수준 줄(더 낮은 것)은 건너뛴다
  for (const line of raw.replace(/\r/g, "").split("\n").slice(0, 200)) {
    due ??= dueOf(line, today);
    if (/^[\s|:+-]+$/.test(line)) continue; // 표 구분 줄 |---|---|
    let cells = line.split(/\t|\s\|\s|\|/).map((c) => c.trim().replace(BULLET, "")).filter(Boolean);
    if (!cells.length) continue;
    if (cells.every((c) => HEAD.test(c.replace(/\s*\(.*\)$/, "")))) continue; // 표 머리 줄
    let points = 0;
    cells = cells.filter((c) => {
      const m = c.match(/^(\d{1,3})\s?점?$/);
      if (m) points = Math.max(points, +m[1]);
      return !m;
    });
    // 수준이 칸마다 있는 줄("자료 | 3개 이상(10) | 2개(7) | 1개(4)"): 맨 위 수준만
    const scored = cells.map((c) => /\(\s?\d{1,3}\s?점?\s?\)|\d{1,3}\s?점/.test(c));
    if (cells.length >= 3 && scored.slice(1).filter(Boolean).length >= 2) cells = cells.slice(0, 2);
    if (!cells.length) continue;
    cells = cells.map((c) => c.replace(/\(\s?(\d{1,3})\s?\)$/, (_, p) => ((points = Math.max(points, +p)), "")).trim()); // "구체적임(5)"
    let s = cells.join(": ").replace(/^평가 ?(요소|항목)\s*[:：]\s*/, "").trim();
    const lv = s.match(LEVEL);
    if (lv) {
      if (level) continue;
      level = true;
      s = (head ? head + ": " : "") + s.slice(lv[0].length).replace(/^[(\[｜\s]*(\d{1,3}\s?점?)?\s*[)\]]?\s*[:：]?\s*/, (m, p) => ((points = Math.max(points, parseInt(p) || 0)), ""));
    } else level = false;
    for (const m of s.matchAll(POINTS)) points = Math.max(points, +m[1]);
    s = s.replace(POINTS, " ").replace(/\(\s*\)/g, "").replace(/\s{2,}/g, " ").replace(/^[\s:：]+|[\s:：]+$/g, "");
    const tests = testsOf(s);
    const info = INFO.test(s) && !tests.some((t) => t.t !== "need");
    if (!lv && !tests.length && (!CRIT.test(s) || /[:：]$/.test(s))) {
      head = s.length <= 20 ? s.replace(/[:：]$/, "") : "";
      continue;
    }
    if (!lv) head = "";
    if (info || dueOf(s, today)) continue;
    const text = s.length > 90 ? s.slice(0, 88) + "…" : s;
    if (!items.some((x) => x.text === text)) items.push({ text, points, tests });
  }
  return { items: items.slice(0, 20), due };
}

/* ---------- 글과 맞춰 보기 ---------- */

/** 출처로 보이는 줄. "챗GPT를 썼다."처럼 문장으로 끝나고 출처 표시가 없는 줄은 안 센다 */
const SOURCE = /https?:|「|『|《|〈|(19|20)\d\d|출판|지음|지은이|누리집|홈페이지|사이트|신문|기사|뉴스|방송|논문|학회|연구소|\.(kr|com|org|net)\b/;
const isSource = (l: string) => SOURCE.test(l) || !/다\.?\s*$/.test(l.trim());

/** 참고 문헌 칸의 줄 수와 칸 밖의 주소 수 */
export function sourcesOf(text: string): number {
  const lines = text.split("\n");
  const heads = headingLines(text);
  let inRef = false, n = 0;
  const urls = new Set<string>();
  for (const [i, l] of lines.entries()) {
    if (heads.has(i)) {
      inRef = /참고|출처|문헌|인용/.test(l);
      continue;
    }
    if (inRef && l.trim().length > 3 && isSource(l)) n++;
    else for (const u of l.match(/https?:\/\/[^\s)]+/g) ?? []) urls.add(u);
  }
  return n + urls.size;
}

export function countsOf(text: string): Record<What, number> {
  const bs = blocksOf(text);
  const tables = bs.filter((b): b is Table => b.t === "table");
  const c = { 출처: sourcesOf(text), 표: tables.length, 그래프: tables.reduce((k, t) => k + t.charts.length, 0), 사진: bs.length - tables.length, 시각: 0 };
  c.시각 = c.표 + c.그래프 + c.사진;
  return c;
}

export type Mark = { text: string; points: number; state: "done" | "todo" | "self"; notes: string[] };

const fmt = (n: number) => n.toLocaleString("ko-KR");
const span = (t: Extract<Test, { t: "len" }>) =>
  t.max === Infinity ? `${fmt(t.min)}${t.unit} 이상` : t.min ? `${fmt(t.min)}~${fmt(t.max)}${t.unit}` : `${fmt(t.max)}${t.unit}까지`;

/** spell: 내기 전 점검에서 찾은 맞춤법 수. 모르면 -1 */
export function markRubric(r: Rubric, text: string, spell = -1): Mark[] {
  const counts = countsOf(text);
  const size = countText(text.replace(/\n/g, ""));
  const heads = headingLines(text);
  const body = text.split("\n").filter((_, i) => !heads.has(i)).join("\n"); // 소제목 "탐구 동기"만 있는 것은 쓴 것이 아니다
  const filled = sections(text).filter((s) => s.chars).map((s) => s.title);
  return r.items.map((it) => {
    const notes: string[] = [];
    let todo = false, sure = 0;
    for (const t of it.tests) {
      if (t.t === "len") {
        const have = t.unit === "바이트" ? size.bytes : t.bare ? size.noSpace : size.chars;
        const ok = have >= t.min && have <= t.max;
        notes.push(`지금 ${fmt(have)}${t.unit}${t.bare ? "(공백 빼고)" : ""}, ${span(t)}`);
        todo ||= !ok;
        sure++;
      } else if (t.t === "count") {
        const ok = counts[t.what] >= t.min;
        notes.push(`${t.what === "시각" ? "표·그래프·사진" : t.what} ${counts[t.what]}개, ${t.min}개 이상`);
        todo ||= !ok;
        sure++;
      } else if (t.t === "need") {
        const n = NEEDS[t.id];
        const ok = n.has.test(body) || filled.some((s) => n.title?.test(s));
        if (!ok) notes.push(n.why);
        todo ||= !ok;
        sure++;
      } else if (t.t === "spell" && spell >= 0) {
        if (spell) notes.push(`맞춤법·띄어쓰기 ${spell}곳`);
        todo ||= spell > 0;
        sure++;
      } else if (t.t === "pages") notes.push(`${t.text}: 완성본에서 쪽 수를 봐요`);
    }
    return { text: it.text, points: it.points, state: !sure ? "self" : todo ? "todo" : "done", notes };
  });
}

/** 기준표에 있는데 글에 없는 것. 빈 곳 찾기가 이것도 묻는다 */
export function rubricNeeds(r: Rubric, text: string): Need[] {
  const out: Need[] = [];
  const counts = countsOf(text);
  const short = (s: string) => (s.length > 30 ? s.slice(0, 29) + "…" : s);
  for (const it of r.items)
    for (const t of it.tests) {
      const why = `채점 기준에 있어요: ${short(it.text)}`;
      if (t.t === "need" && !out.some((n) => n.id === t.id)) out.push({ ...NEEDS[t.id], why });
      if (t.t === "count" && t.what === "출처" && counts.출처 < t.min && !out.some((n) => n.id === "source"))
        out.push(
          counts.출처
            ? { ...NEED.source, id: "source", has: /(?!)/, title: undefined, why: `${why} (지금 ${counts.출처}개)`, ask: `출처를 ${t.min - counts.출처}개 더 적어 줘`, hint: "예: 책 이름, 지은이, 출판사, 해 / 누리집 이름과 주소" }
            : { ...NEED.source, why },
        );
    }
  return out;
}
