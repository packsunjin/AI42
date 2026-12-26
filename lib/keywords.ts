import { withoutMarkers } from "./blocks";
import { KINDS } from "./templates";

/**
 * 문서에서 많이 나온 낱말을 센다. 형태소 분석기 없이 조사·어미를 떼는 간단한 방식.
 * "미세플라스틱이", "미세플라스틱을" → "미세플라스틱"
 */
const JOSA = [
  "으로부터", "에서부터", "에게서", "으로써", "으로서", "이라는", "에서는", "에서도", "에게는", "으로는", "이라고",
  "라는", "에서", "에게", "까지", "부터", "처럼", "보다", "으로", "이랑", "이나", "에는", "에도", "와의", "과의", "들이", "들을", "들의", "들은",
  "은", "는", "이", "가", "을", "를", "에", "의", "로", "와", "과", "도", "만", "랑", "나", "들",
];
const EOMI = [
  "하였으며", "하였다", "했으며", "하면서", "하였고", "되었다", "시켰다", "했는데", "한다는",
  "하다", "했다", "한다", "하는", "하여", "하고", "해서", "했고", "하기", "하며", "하게", "했던", "되어", "되는", "된다", "시킴", "시켜",
  "함", "됨", "한", "된", "해", "할", "될", // 분해할 → 분해
];
const STOP = new Set(
  (
    "그리고 그래서 하지만 그러나 또한 또는 그런데 따라서 통해 대해 대한 위해 위한 관련 관한 경우 정도 때문 이번 다음 이후 이전 얼마 얼마나 " +
    "우리 저희 자신 이것 그것 저것 여기 거기 무엇 어떤 어떻게 누가 누구 모든 각각 서로 가장 매우 많이 조금 더욱 아주 정말 " +
    "있다 없다 있는 없는 있음 없음 같은 같이 같다 하다 되다 이다 아니 이상 이하 사용 활용 진행 내용 부분 생각 결과 방법 " +
    "보다 따라 따른 의한 보고 미치 위쪽 아래쪽 싶다 하여 중요 필요 다양 " +
    "the and for with that this from are was were have has"
  ).split(" "),
);
/** 인사말, "저는" 같은 말, 뜻 없이 붙는 말 */
const CHAT = new Set(
  (
    "저는 저도 저의 저를 저만 제가 저와 나는 나도 나의 나를 내가 나와 너는 네가 이는 그는 " +
    "안녕 안녕하세 안녕하십 여러분 감사 고맙 반갑 죄송 이름 저희들 우리들 " +
    "먼저 우선 그럼 이제 지금 오늘 어제 내일 바로 다시 계속 항상 거의 약간 일단 만약 혹시 비록 및 " +
    "것이 것은 것을 것도 것과 거의 수가 수도 점이 점을 점은 때는 때에 뿐만 만큼 모두 전부 다른 여러 새로운 이런 그런 저런 이러한 그러한 " +
    "학년 때문에 통하 대하 위하 관하 의하 인하 좋아 가능 " +
    "ㅋㅋ ㅎㅎ"
  ).split(" "),
);
/** 존댓말 끝: "탐구했습니다" → 탐구, "학생입니다" → 학생, "안녕하세요" → 안녕 */
const POLITE =
  /(하였습니다|되었습니다|시켰습니다|했습니다|됐습니다|이었습니다|였습니다|습니다|합니다|됩니다|입니다|습니까|입니까|합니까|하십시오|하세요|이에요|예요|했어요|됐어요|해요|돼요|네요|세요|어요|아요|에요|여요|지요|죠)$/;
/** 앞이 명사인 것 (나머지는 "먹었습니다"처럼 동사라서 버린다) */
const NOUN_POLITE = /^(하|되|시켰|했|됐|합|됩|입|이었|이에|예|해|돼)/;
/** "저는 박선진입니다" 처럼 자기를 소개한 이름 */
const INTRO = /(?:저는|나는|이름은)\s+(?:\d+\S*\s+){0,3}([김이박최정강조윤장임한오서신권황안송전홍고문양손배백허유남심노][가-힣]{2})(?=\s*(?:입니다|이고|이라|라고|합니다|이에요|예요|이다|[.,\n]|$))/g;

const HEADINGS = new Set(
  KINDS.flatMap((k) => k.body.split("\n"))
    .map((l) => l.trim())
    .filter(Boolean),
);

/** 동사·형용사로 끝나는 말 (먹었다, 많았다, 높을수록, 먹으면서) */
const VERBY = /(었다|았다|였다|인다|는다|싶다|면서|수록|으면|어서|아서|었고|았고|지만|으며|겠다|ㄴ다)$/;

/** 받침 번호 (없으면 0, ㅆ = 20) */
const jong = (ch: string) => {
  const c = ch.charCodeAt(0) - 0xac00;
  return c >= 0 && c < 11172 ? c % 28 : -1;
};
/** 형태소 분석기 없이 잡는 동사·형용사 꼴: 궁금해졌다, 바꿨다, 배우고, 다르게 */
export function isVerbForm(w: string): boolean {
  if (w.length < 2) return false;
  const last = w[w.length - 1];
  const prev = w[w.length - 2];
  if (last === "다" && w.length >= 3 && (jong(prev) === 20 || "했졌웠렸됐갔왔봤줬켰쳤겼녔".includes(prev))) return true;
  if (/(하다|되다|지다|해지다|이다|스럽다|롭다|답다)$/.test(w) && w.length >= 3) return true;
  if (last === "고" && w.length >= 3 && "우하되지리치기르오주두아어여워려".includes(prev) && jong(prev) === 0) return true;
  if (/(르게|롭게|쉽게|렵게|높게|낮게|많게|적게|크게|작게|같게|길게|짧게|하게|답게|있게|없게)$/.test(w)) return true;
  if (/(해서|해야|하면|하니|하자|해도|했을|하던|하는지|었는지|았는지|을까|ㄹ까|는지)$/.test(w)) return true;
  if (/(려면|려고|도록|는데|던데|라서|니까|면서)$/.test(w) && w.length >= 3) return true;
  if (/[이히리기우추하되]는$/.test(w) && w.length >= 3) return true;
  if (last === "다" && w.length <= 3 && jong(prev) === 4 && !/^(판다|만다)$/.test(w)) return true; // 된다, 한다, 간다
  return false;
}

function stem(w: string) {
  if (/^[a-z0-9]+$/i.test(w)) return w.toLowerCase();
  for (const e of EOMI) if (w.length - e.length >= 2 && w.endsWith(e)) return w.slice(0, -e.length);
  for (const j of JOSA) if (w.length - j.length >= 2 && w.endsWith(j)) return w.slice(0, -j.length);
  return w;
}

/** 글에 나온 말 하나 → 키워드. 키워드가 아니면 null */
function toWord(raw: string): string | null {
  const end = raw.match(POLITE)?.[0];
  if (end) {
    const head = raw.slice(0, -end.length);
    if (head.length < 2 || !NOUN_POLITE.test(end)) return null;
    raw = head;
  } else if (VERBY.test(raw) || isVerbForm(raw)) return null;
  if (JOSA.includes(raw)) return null; // "3%에서"의 에서
  if (CHAT.has(raw) || (raw.length === 2 && raw[1] === "를")) return null; // 표를, 나를
  const w = stem(raw);
  if (w.length < 2 || STOP.has(w) || STOP.has(raw) || CHAT.has(w)) return null;
  if (/^[a-z0-9]+$/.test(w) && (w.length < 3 || /^(.)\1+$/.test(w))) return null; // mm, cm 같은 단위와 dddd
  if (w.length === 2 && /[고게며에]$/.test(raw) && raw === w) return null; // 먹고, 넣고, 개에
  return w;
}

export type Keyword = { word: string; n: number };

export function keywords(text: string, max = 36): Keyword[] {
  text = withoutMarkers(text);
  const counts = new Map<string, number>();
  const names = new Set([...text.matchAll(INTRO)].map((m) => m[1]));
  for (const line of text.split("\n")) {
    if (HEADINGS.has(line.trim())) continue; // 양식 제목은 세지 않는다
    for (const raw of line.match(/[가-힣]+|[A-Za-z][A-Za-z0-9]+/g) ?? []) {
      const w = toWord(raw);
      if (!w || names.has(w)) continue;
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([word, n]) => ({ word, n }))
    .sort((a, b) => b.n - a.n || b.word.length - a.word.length)
    .slice(0, max);
}

/** 낱말이 들어간 문장들 */
export function sentencesWith(text: string, word: string, max = 4) {
  return text
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s && s.toLowerCase().includes(word.toLowerCase()) && !HEADINGS.has(s))
    .slice(0, max);
}

/** 별자리 지도용: 키워드(별)와 같은 문장에 함께 나온 횟수(선). goal 이 있으면 마지막 별이 진로 별. */
export type Graph = {
  nodes: (Keyword & { goal?: boolean; group?: string })[];
  edges: { a: number; b: number; w: number; label?: string }[];
  groups?: { name: string; summary: string }[];
};

const TOKEN = /[가-힣]+|[A-Za-z][A-Za-z0-9]+/g;
const SENTENCE = /(?<=[.!?。])\s+|\n+/;

export function keywordGraph(text: string, max = 28, goal = ""): Graph {
  text = withoutMarkers(text);
  const terms = goal
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  const isGoal = (w: string) => terms.some((t) => w.includes(t) || t.includes(w));
  const nodes: Graph["nodes"] = keywords(text, max + 4)
    .filter((k) => !terms.length || !isGoal(k.word))
    .slice(0, max);
  const index = new Map(nodes.map((k, i) => [k.word, i]));
  const g = nodes.length;
  let goalHits = 0;
  const weight = new Map<string, number>();
  for (const sentence of text.split(SENTENCE)) {
    if (HEADINGS.has(sentence.trim())) continue;
    const seen = new Set<number>();
    for (const raw of sentence.match(TOKEN) ?? []) {
      const i = index.get(toWord(raw) ?? "");
      if (i !== undefined) seen.add(i);
    }
    if (terms.length && terms.some((t) => sentence.includes(t))) {
      seen.add(g);
      goalHits++;
    }
    const ids = [...seen].sort((x, y) => x - y);
    for (let x = 0; x < ids.length; x++)
      for (let y = x + 1; y < ids.length; y++) {
        const k = ids[x] + "-" + ids[y];
        weight.set(k, (weight.get(k) ?? 0) + 1);
      }
  }
  if (terms.length) nodes.push({ word: goal.trim(), n: Math.max(1, goalHits), goal: true });
  const edges = [...weight].map(([k, w]) => {
    const [a, b] = k.split("-").map(Number);
    return { a, b, w };
  });
  return { nodes, edges };
}

/** 낱말마다 누가 가장 많이 썼는지. runs 는 lib/docs.ts authorship() 결과 */
export function ownersOf(runs: { text: string; userId: number | null }[]) {
  const by = new Map<string, Map<number, number>>();
  for (const r of runs) {
    if (r.userId === null) continue;
    for (const raw of r.text.match(TOKEN) ?? []) {
      const w = toWord(raw);
      if (!w) continue;
      const m = by.get(w) ?? new Map<number, number>();
      m.set(r.userId, (m.get(r.userId) ?? 0) + 1);
      by.set(w, m);
    }
  }
  const out: Record<string, number> = {};
  for (const [w, m] of by) out[w] = [...m].sort((a, b) => b[1] - a[1])[0][0];
  return out;
}

/** AI 분석 결과(lib/galaxyAi.ts)로 별자리를 만든다. 별 크기는 글에 실제로 나온 횟수. */
export function aiGraph(
  text: string,
  a: {
    concepts: { name: string; aliases: string[]; group: string }[];
    links: { a: string; b: string; label: string }[];
    groups: { name: string; summary: string }[];
  },
  goal = "",
): Graph {
  const lower = text.toLowerCase();
  const count = (s: string) => {
    if (!s) return 0;
    let n = 0;
    for (let i = lower.indexOf(s.toLowerCase()); i >= 0; i = lower.indexOf(s.toLowerCase(), i + s.length)) n++;
    return n;
  };
  const concepts = a.concepts.filter((c) => c.name.trim()).slice(0, 40);
  const nodes: Graph["nodes"] = concepts.map((c) => ({
    word: c.name.trim(),
    n: Math.max(1, ...[c.name, ...c.aliases].map(count)),
    group: c.group,
  }));
  const index = new Map(nodes.map((k, i) => [k.word, i]));
  const terms = goal.split(/[\s,]+/).filter((t) => t.length >= 2);
  const g = nodes.length;
  let goalHits = 0;
  const weight = new Map<string, { w: number; label?: string }>();
  const add = (x: number, y: number, label?: string) => {
    if (x === y) return;
    const k = Math.min(x, y) + "-" + Math.max(x, y);
    const cur = weight.get(k) ?? { w: 0 };
    weight.set(k, { w: cur.w + 1, label: label ?? cur.label });
  };
  for (const sentence of text.split(SENTENCE)) {
    const low = sentence.toLowerCase();
    const seen = concepts
      .map((c, i) => ([c.name, ...c.aliases].some((t) => t && low.includes(t.toLowerCase())) ? i : -1))
      .filter((i) => i >= 0);
    if (terms.length && terms.some((t) => sentence.includes(t))) {
      seen.push(g);
      goalHits++;
    }
    for (let x = 0; x < seen.length; x++) for (let y = x + 1; y < seen.length; y++) add(seen[x], seen[y]);
  }
  for (const l of a.links) {
    const x = index.get(l.a.trim());
    const y = index.get(l.b.trim());
    if (x !== undefined && y !== undefined) add(x, y, l.label);
  }
  if (terms.length) nodes.push({ word: goal.trim(), n: Math.max(1, goalHits), goal: true });
  const edges = [...weight].map(([k, v]) => {
    const [x, y] = k.split("-").map(Number);
    return { a: x, b: y, w: v.w, label: v.label };
  });
  return { nodes, edges, groups: a.groups };
}
