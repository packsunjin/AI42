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
  "함", "됨", "한", "된", "해",
];
const STOP = new Set(
  (
    "그리고 그래서 하지만 그러나 또한 또는 그런데 따라서 통해 대해 대한 위해 위한 관련 관한 경우 정도 때문 이번 다음 이후 이전 " +
    "우리 저희 자신 이것 그것 저것 여기 거기 무엇 어떤 어떻게 누가 누구 모든 각각 서로 가장 매우 많이 조금 더욱 아주 정말 " +
    "있다 없다 있는 없는 있음 없음 같은 같이 같다 하다 되다 이다 아니 이상 이하 사용 활용 진행 내용 부분 생각 결과 방법 " +
    "보다 따라 보고 미치 위쪽 아래쪽 싶다 하여 중요 필요 다양 " +
    "the and for with that this from are was were have has"
  ).split(" "),
);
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

export type Keyword = { word: string; n: number };

export function keywords(text: string, max = 36): Keyword[] {
  const counts = new Map<string, number>();
  for (const line of text.split("\n")) {
    if (HEADINGS.has(line.trim())) continue; // 양식 제목은 세지 않는다
    for (const raw of line.match(/[가-힣]+|[A-Za-z][A-Za-z0-9]+/g) ?? []) {
      if (VERBY.test(raw) || isVerbForm(raw)) continue;
      const w = stem(raw);
      if (w.length < 2 || STOP.has(w) || STOP.has(raw)) continue;
      if (/^[a-z0-9]+$/.test(w) && w.length < 3) continue; // mm, cm 같은 단위
      if (w.length === 2 && /[고게며에]$/.test(raw) && raw === w) continue; // 먹고, 넣고, 개에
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
      const i = index.get(stem(raw));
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
      const w = stem(raw);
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
