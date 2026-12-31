import { CHARTS, type ChartData, type ChartKind } from "./blocks";
import { brief, secondsOf, sentencesOf, speak } from "./brief";
import { fillFrame } from "./josa";
import type { Paper, PaperBlock, PaperSection } from "./paper";
import { factsOf } from "./tableSay";

/*
 * 발표. 보고서(lib/paper.ts)를 한 장에 한 가지씩 말하는 발표 자료와 대본으로 바꾼다. AI 없이, 글에 있는 말만 쓴다.
 * 문서를 고치면 손대지 않은 장은 저절로 따라 바뀌고(syncDeck), 학생이 고친 장은 그대로 둔다.
 * 모양은 lib/slideLayout.ts, 화면은 components/SlideView.tsx, 파일은 lib/pptx.ts.
 */

export type SlidePic =
  | { t: "chart"; title: string; kind: ChartKind; data: ChartData }
  | { t: "table"; title: string; rows: string[][] }
  | { t: "photo"; title: string; name: string };
export const LOOKS = ["title", "text", "steps", "big", "pic", "refs", "end"] as const;
export type SlideLook = (typeof LOOKS)[number];
export type Slide = {
  id: string; // 문서에서 만든 장은 어느 칸에서 왔는지가 이름이다
  base: string; // 문서에서 막 만들었을 때의 지문. 지금과 다르면 학생이 고친 것
  look: SlideLook;
  title: string;
  lines: string[]; // 화면에 띄울 말. big 은 첫 줄이 큰 숫자
  script: string; // 말할 것
  who: string; // 말할 사람
  pic?: SlidePic;
};
export const THEME_IDS = ["sky", "paper", "board", "grid", "marker"] as const;
export type ThemeId = (typeof THEME_IDS)[number];
export type Deck = { theme: ThemeId; minutes: number; slides: Slide[]; cut: string[] }; // cut: 학생이 뺀 장
export const MINUTES = [3, 5, 10];
/** 고를 수 있는 발표 시간. 처음 만들 때는 MINUTES 셋만 보여 준다 */
export const TALK_MINUTES = [2, 3, 4, 5, 7, 10];

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};
export const stamp = (s: Pick<Slide, "look" | "title" | "lines" | "script" | "pic">) => hash(JSON.stringify([s.look, s.title, s.lines, s.script, s.pic ?? null]));
export const isEdited = (s: Slide) => s.base !== stamp(s);

/* ---------- 보고서 → 발표 ---------- */

type Role = "why" | "ask" | "how" | "found" | "mean" | "end" | "limit" | "refs" | "ai" | "qna" | "other";
const ROLES: [Role, RegExp][] = [
  ["ai", /^AI /],
  ["qna", /예상 질문/],
  ["refs", /참고|출처|문헌/],
  ["end", /결론|맺음|마치며/],
  ["limit", /한계|아쉬|후속|더 알아|더 해|더 알고|다음에|개선|오차|제언|고칠/],
  ["end", /느낀|알게 된|배운 점|배우고|달라|변화|소감/],
  ["mean", /해석|고찰|생각|분석|논의|의미|근거/],
  ["found", /결과|알아낸|요약|인상|찾아본|추가 탐구/],
  ["how", /방법|과정|준비물|변인|역할|절차|설계|재료|순서|알아봤/],
  ["ask", /질문|가설|목적|목표/],
  ["why", /동기|배경|까닭|이유|왜|선정|시작|단원|교과|개념|서론|들어가/],
];
/** 칸 이름을 보고 무엇을 적는 칸인지 */
export const roleOf = (name: string): Role => ROLES.find(([, re]) => re.test(name))?.[0] ?? "other";
const NAME: Partial<Record<Role, string>> = {
  why: "왜 궁금했나", ask: "알아보고 싶었던 것", how: "어떻게 알아봤나", found: "무엇을 알아냈나",
  mean: "왜 그런 결과가 나왔나", end: "그래서 알게 된 것", limit: "아쉬운 점과 다음에 할 것", refs: "참고한 자료",
};

/** 제목을 질문으로: "소금물 농도에 따른 콩의 발아율 변화" → "소금물 농도에 따라 콩의 발아율은 어떻게 달라질까?" */
export function asQuestion(title: string): string {
  const t = title.trim();
  if (/[?？]$/.test(t)) return t;
  let m = t.match(/^(.+?)에 따른 (.+?)(?:의)?\s?(?:변화|차이|비교|측정|탐구|관찰|분석)*(?: 실험| 연구| 탐구)?$/);
  if (m) return `${m[1]}에 따라 ${fillFrame("{}은/는", m[2])} 어떻게 달라질까?`;
  m = t.match(/^(.+?)에 (\S+(?: \S+)?)[이가] (?:미치는|주는) 영향(?: .*)?$/);
  if (m) return `${fillFrame("{}은/는", m[2])} ${m[1]}에 어떤 영향을 줄까?`;
  m = t.match(/^(.+?)[이가] (.+?)에 (?:미치는|주는) 영향(?: .*)?$/);
  if (m) return `${fillFrame("{}은/는", m[1])} ${m[2]}에 어떤 영향을 줄까?`;
  m = t.match(/^(.+?[와과] .+?)의 (?:관계|상관관계)(?: .*)?$/);
  if (m) return `${fillFrame("{}은/는", m[1])} 어떤 관계가 있을까?`;
  m = t.match(/^(.+?)별 (.+?) (?:비교|차이|조사)$/);
  if (m) return `${m[1]}마다 ${fillFrame("{}은/는", m[2])} 얼마나 다를까?`;
  return t;
}

const NUMBER = /\d[\d,.]*\s?(?:%p?|℃|도|배|명|개|점|원|초|분|시간|일|주|cm|mm|km|m|kg|mg|g|mL|ml|L|mV|V|mA|A|W|dB|회|번)?/;
const EMPTY_TALK = /꾸준히|앞으로도|뜻깊|보람|소중한|의미 있는 시간|많은 것을 배/;
/** 화면에 띄우고 말할 만한 문장인지 */
function worth(s: string, i: number, keys: string[]): number {
  let n = i === 0 ? 1.2 : 0;
  if (NUMBER.test(s)) n += 1.6;
  if (/때문|따라서|그래서|결과|까닭|이유|궁금|가설|예상/.test(s)) n += 1;
  n += Math.min(1.5, keys.filter((k) => s.includes(k)).length * 0.5);
  if (EMPTY_TALK.test(s)) n -= 3;
  if (s.length > 90) n -= 0.8;
  return n;
}
const best = (list: string[], keys: string[], enough: (chosen: string[]) => boolean): string[] => {
  const order = list.map((s, i) => ({ s, i, w: worth(s, i, keys) })).sort((a, b) => b.w - a.w);
  const got: typeof order = [];
  for (const x of order) {
    if (got.length && enough(got.map((g) => g.s))) break;
    got.push(x);
  }
  return got.sort((a, b) => a.i - b.i).map((g) => g.s);
};
/** 누구나 하는 말은 다른 말이 있으면 뺀다 */
const solid = (list: string[]) => (list.some((s) => !EMPTY_TALK.test(s)) ? list.filter((s) => !EMPTY_TALK.test(s)) : list);
const show = (list: string[], keys: string[], max: number) =>
  best(solid(list), keys, (c) => c.flatMap((s) => brief(s)).length >= max).flatMap((s) => brief(s)).slice(0, max);

/** 그래프나 표가 말하는 것: 제목 한 줄, 크게 볼 숫자, 말로 할 문장 */
function headline(rows: string[][] | undefined, title: string, data?: ChartData): { title: string; lines: string[]; say: string } | null {
  const table = rows ?? (data && [[data.x, ...data.series.map((s) => s.name)], ...data.labels.map((l, i) => [l, ...data.series.map((s) => String(s.values[i] ?? ""))])]);
  const f = table && factsOf({ rows: table, title }, { cols: data?.series.map((s) => s.name) ?? [] })[0];
  if (!f) return null;
  const text = f.text.replace(/\.$/, "");
  const move = text.match(/ (\S+)에서 (\S+?)(?:으로|로) (\S+)$/);
  if (move) return { title: text.replace(/ \S+에서 \S+?(?:으로|로)(?= \S)/g, ""), lines: [`${move[1]} → ${move[2]}`], say: f.text };
  const top = text.match(/^(.+?) (\S+?)(?:으로|로) (가장 \S+?)고, (.+?)[이가] (\S+?)(?:으로|로) 가장/);
  if (top) return { title: `${top[1]} ${top[3]}다`, lines: [`${f.at} ${f.value}`, `${top[4]} ${top[5]}`], say: f.text };
  return { title: text, lines: [], say: f.text };
}

export function deckOf(paper: Paper, o: { kind: string; minutes: number; subject: string; team: string; names: string[] }): Slide[] {
  type Draft = Omit<Slide, "base" | "who" | "script"> & { rank: number; pool: string[]; open?: string; weight: number };
  const out: Draft[] = [];
  const keys = [...new Set((paper.title.match(/[가-힣A-Za-z]{2,}/g) ?? []).map((w) => w.replace(/(에|의|을|를|은|는|이|가|와|과|에서|에게|으로|로)$/, "")).filter((w) => w.length > 1))];
  const max = o.minutes >= 10 ? 4 : 3;
  const used = new Map<string, number>();
  const idOf = (s: string) => {
    const n = (used.get(s) ?? 0) + 1;
    used.set(s, n);
    return n > 1 ? `${s} ${n}` : s;
  };
  let title = paper.title;
  const refs: string[] = [];
  let asked = "";

  const headingOf = (s: PaperSection) => s.title.replace(/^\d+\.\s*/, "").replace(/^\d{1,2}장\s*[:.]?\s*/, "");
  for (const s of paper.sections) {
    const name = headingOf(s);
    const role = !name ? "other" : roleOf(name);
    const blocks = s.blocks.filter((b) => b.t !== "h1");
    if (o.kind === "slides" && /^제목/.test(name)) {
      const t = blocks.find((b) => b.t === "p" || b.t === "li");
      if (t && "text" in t) title = t.text;
      continue;
    }
    if (role === "qna") continue;
    if (role === "refs" || role === "ai") {
      const texts = blocks.flatMap((b) => (b.t === "p" || b.t === "li" ? [b.text] : []));
      if (role === "refs") refs.push(...texts.slice(0, 8));
      else if (texts[0]) refs.push(`AI 활용: ${texts[0].replace(/^(글자리 밖에서 쓴|사용한) AI:\s*/, "")}`);
      continue;
    }
    const heading = o.kind === "slides" || !NAME[role] ? name : NAME[role]!;
    const pics = blocks.filter((b): b is Extract<PaperBlock, { t: "table" | "chart" | "photo" }> => b.t === "table" || b.t === "chart" || b.t === "photo");
    // 그래프가 있으면 그 표는 띄우지 않는다. 글은 바로 앞이나 뒤의 그림에 붙인다
    const shown = pics.filter((b, i) => !(b.t === "table" && (pics[i + 1]?.t === "chart" || b.rows.length > 9 || b.rows[0].length > 7)));
    const near = new Map<PaperBlock, string[]>(shown.map((b) => [b, []]));
    const free: string[] = [];
    const items: string[] = [];
    let cur: PaperBlock | undefined = shown[0];
    let table: { rows: string[][]; title: string } | undefined;
    const from = new Map<PaperBlock, { rows: string[][]; title: string }>();
    for (const b of blocks) {
      if (b.t === "table") table = b;
      if (b.t === "chart" && table) from.set(b, table);
      if (near.has(b)) cur = b;
      if (b.t !== "p" && b.t !== "li") continue;
      if (b.t === "li") items.push(b.text);
      for (const x of b.t === "li" ? [b.text] : sentencesOf(b.text)) {
        const mine = cur && near.get(cur)!;
        if (mine && role !== "how" && mine.length < 3) mine.push(x);
        else free.push(x);
      }
    }
    if (role === "ask") asked ||= sentencesOf(blocks.flatMap((b) => ("text" in b ? [b.text] : [])).join("\n")).find((x) => /\?$/.test(x) && x.length <= 45) ?? "";

    // 글
    if (free.length) {
      const id = idOf(`${role}:${name}`);
      const first = role === "how" ? !/변인|준비물|재료|역할/.test(name) : !out.some((d) => d.id.startsWith(`${role}:`));
      const steps = role === "how" && !/변인|준비물|재료|역할/.test(name) ? (items.length >= 2 ? items : free.length >= 2 && !shown.length ? free : []) : [];
      const rank = role === "how" ? (/변인|역할/.test(name) ? 3 : /준비물|재료/.test(name) ? 4 : 1) : ({ why: 1, ask: 2, found: 1.6, mean: 1.5, end: 1, limit: 2 } as Partial<Record<Role, number>>)[role] ?? 1.8;
      const pageTitle = first ? heading : name;
      const strong = role === "found" && !shown.length ? free.map((x) => ({ x, m: x.match(/(\d\S*?)에서 (\d\S*?)(?:으로|로)(?=[\s,])/), n: x.match(/(?:평균|모두|약|전체|가장 \S+) (\d[\d,.]*\s?(?:%|배|명|℃|도|점|mV|V|cm|초|분|시간|일|개|회|번|원))/) ?? x.match(/(\d[\d,.]*\s?(?:%|배|명|℃|점|mV|V|cm))/) })).find((y) => y.m || y.n) : undefined;
      if (strong) {
        out.push({ id: idOf(`숫자:${name}`), look: "big", title: heading, lines: [strong.m ? `${strong.m[1]} → ${strong.m[2]}` : strong.n![1], ...brief(strong.x, 40).slice(0, 2)], rank: 1, pool: [strong.x], weight: 1 });
        const rest = free.filter((x) => x !== strong.x);
        if (rest.length) out.push({ id, look: "text", title: "더 알아낸 것", lines: show(rest, keys, max), rank: 2.4, pool: rest, weight: 1 });
      } else if (steps.length)
        out.push({ id, look: "steps", title: pageTitle, lines: steps.slice(0, 6).map((x) => brief(x, 60)[0]), rank, pool: free, weight: 1 });
      else out.push({ id, look: "text", title: pageTitle, lines: show(free, keys, max), rank, pool: free, weight: 1 });
    }

    // 그래프, 표, 사진은 한 장에 하나씩
    shown.forEach((b, i) => {
      const said = near.get(b)!;
      const rank = (role === "found" || role === "other" ? 1.2 : 2.2) + (b.t === "photo" ? 0.7 : 0) + i * 0.15;
      if (b.t === "photo") {
        out.push({ id: idOf(`사진:${b.name}`), look: "pic", title: b.title || heading, lines: show(said, keys, 2), pic: { t: "photo", title: b.title, name: b.name }, rank, pool: said.length ? said : b.title ? [`사진은 ${b.title}이다.`] : [], weight: 0.7 });
        return;
      }
      const h = headline(b.t === "table" ? b.rows : from.get(b)?.rows, from.get(b)?.title || b.title, b.t === "chart" ? b.data : undefined);
      const digits = (h?.say.match(/\d[\d.,]*/g) ?? []).slice(-2);
      const same = h && said.some((x) => digits.length > 0 && digits.every((d) => x.includes(d)));
      const pic: SlidePic = b.t === "chart" ? { t: "chart", title: b.title, kind: b.kind, data: b.data } : { t: "table", title: b.title, rows: b.rows };
      out.push({
        id: idOf(`${b.t === "chart" ? "그래프" : "표"}:${b.title || b.n}`), look: "pic",
        title: h?.title ?? (b.title || heading), lines: (b.t === "chart" && h?.lines) || [], pic, rank,
        pool: h && !same ? [h.say, ...said] : said, open: b.t === "chart" ? "그래프를 보시면 " : "표를 보시면 ", weight: 1.2,
      });
    });
  }
  if (refs.length) out.push({ id: "refs", look: "refs", title: NAME.refs!, lines: refs, rank: 1, pool: [], open: "참고한 자료입니다.", weight: 0.1 });

  // 제목과 끝 장을 더하면 3분 7장, 5분 9장. 문서의 그래프와 사진은 먼저 넣는다 (글 장은 둘 이상 남긴다)
  const slots = 2 + o.minutes;
  const must = out.filter((d) => d.pic?.t === "chart" || d.pic?.t === "photo").slice(0, Math.max(2, slots - 2));
  const keep = new Set([...must, ...out.filter((d) => !must.includes(d)).sort((a, b) => a.rank - b.rank).slice(0, Math.max(2, slots - must.length))]);
  const body = out.filter((d) => keep.has(d));

  const big = asked || asQuestion(title);
  const me = o.names.length > 1 ? (o.team ? `${o.team}입니다.` : `${o.names.join(", ")}입니다.`) : o.names[0] ? `${o.names[0]}입니다.` : "";
  const hello = `안녕하세요. ${me ? `${me} ` : ""}${o.names.length > 1 ? "저희는" : "저는"} ${/\?$/.test(big) ? `'${big}'라는 질문으로 탐구했습니다.` : `'${big}'에 대해 말씀드리겠습니다.`}`;
  const under = [big !== title ? title : "", [o.subject, o.team].filter(Boolean).join(", "), o.names.join(", ")].filter(Boolean);
  const first = { id: "title", look: "title" as const, title: big, lines: under, script: hello };
  const last = { id: "last", look: "end" as const, title: "질문 받겠습니다", lines: [o.names.join(", ")].filter(Boolean), script: "들어 주셔서 감사합니다. 궁금한 점이 있으면 질문해 주세요." };

  // 대본: 시간에 맞게 중요한 문장부터 고른다
  const room = o.minutes * 60 - secondsOf(first.script) - secondsOf(last.script);
  const sum = body.reduce((n, d) => n + d.weight, 0) || 1;
  const middle = body.map((d) => {
    const quota = (room * d.weight) / sum;
    const said = best(solid(d.pool), keys, (c) => c.reduce((n, x) => n + secondsOf(x), 0) >= quota * 0.9).map(speak).join(" ");
    return { id: d.id, look: d.look, title: d.title, lines: d.lines, script: `${d.open ?? ""}${said}`.trim(), pic: d.pic };
  });
  return [first, ...middle, last].map((s) => {
    const slide = { ...s, who: "", base: "" } as Slide;
    if (!slide.pic) delete slide.pic;
    return { ...slide, base: stamp(slide) };
  });
}

/** 이어서 한 덩어리씩 맡게 나눈다. 말하는 시간이 비슷하게 */
export function share(slides: Slide[], names: string[]): Slide[] {
  if (!names.length) return slides.map((s) => ({ ...s, who: "" }));
  const time = slides.map((s) => secondsOf(s.script) + 3);
  const total = time.reduce((a, b) => a + b, 0);
  let past = 0;
  return slides.map((s, i) => {
    const mid = past + time[i] / 2;
    past += time[i];
    return { ...s, who: names[Math.min(names.length - 1, Math.floor((mid / total) * names.length))] };
  });
}

/** 문서가 바뀌었을 때. 학생이 고친 장은 두고 나머지만 새것으로 바꾼다 */
export function syncDeck(deck: Deck, fresh: Slide[]): { slides: Slide[]; changed: boolean; stale: Set<string> } {
  const now = new Map(fresh.map((s) => [s.id, s]));
  const stale = new Set<string>();
  let changed = false;
  const slides: Slide[] = [];
  for (const s of deck.slides) {
    const f = now.get(s.id);
    if (isEdited(s) || !s.base) {
      slides.push(s);
      if (f && s.base && f.base !== s.base) stale.add(s.id);
    } else if (!f) changed = true; // 문서에서 없어졌다
    else if (f.base !== s.base) {
      slides.push({ ...f, who: s.who });
      changed = true;
    } else slides.push(s);
  }
  fresh.forEach((f, i) => {
    if (slides.some((s) => s.id === f.id) || deck.cut.includes(f.id)) return;
    // 앞 장의 바로 뒤에 끼운다
    let at = -1;
    for (let k = i - 1; k >= 0 && at < 0; k--) at = slides.findIndex((s) => s.id === fresh[k].id);
    slides.splice(at + 1, 0, { ...f, who: slides[at]?.who ?? slides[at + 1]?.who ?? "" });
    changed = true;
  });
  return { slides, changed, stale };
}

/* ---------- 같이 고치기 ---------- */

/** 바뀐 것만. 둘이 같이 고쳐도 서로의 장을 덮어쓰지 않는다 */
export type Patch = { set?: Slide[]; order?: string[]; drop?: string[]; cut?: string[]; theme?: ThemeId; minutes?: number };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export function diffDeck(from: Deck, to: Deck): Patch | null {
  const old = new Map(from.slides.map((s) => [s.id, s]));
  const ids = to.slides.map((s) => s.id);
  const p: Patch = {};
  const set = to.slides.filter((s) => !same(old.get(s.id), s));
  const drop = from.slides.map((s) => s.id).filter((id) => !ids.includes(id));
  if (set.length) p.set = set;
  if (drop.length) p.drop = drop;
  if (!same(from.slides.map((s) => s.id).filter((id) => ids.includes(id)), ids)) p.order = ids;
  if (!same(from.cut, to.cut)) p.cut = to.cut;
  if (from.theme !== to.theme) p.theme = to.theme;
  if (from.minutes !== to.minutes) p.minutes = to.minutes;
  return Object.keys(p).length ? p : null;
}

export function patchDeck(deck: Deck, p: Patch): Deck {
  const set = new Map(p.set?.map((s) => [s.id, s]));
  let slides = deck.slides.filter((s) => !p.drop?.includes(s.id)).map((s) => set.get(s.id) ?? s);
  slides.push(...[...set.values()].filter((s) => !slides.some((x) => x.id === s.id)));
  if (p.order) {
    // 그사이 남이 넣은 장은 앞 장의 뒤에 그대로 둔다
    const place = new Map(p.order.map((id, i) => [id, i]));
    let at = -1;
    slides = slides.map((s) => ({ s, k: place.has(s.id) ? (at = place.get(s.id)!) : at + 0.5 })).sort((a, b) => a.k - b.k).map((x) => x.s);
  }
  return { theme: p.theme ?? deck.theme, minutes: p.minutes ?? deck.minutes, cut: p.cut ?? deck.cut, slides };
}

/* ---------- 저장된 것 읽기 ---------- */

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []);

function readPic(x: Record<string, unknown> | null | undefined): SlidePic | undefined {
  if (!x || typeof x !== "object") return;
  const title = str(x.title, 120);
  if (x.t === "photo" && str(x.name, 200)) return { t: "photo", title, name: str(x.name, 200) };
  if (x.t === "table") {
    const rows = list(x.rows, 12).map((r) => list(r, 10).map((c) => str(c, 80)));
    if (rows.length > 1 && rows.every((r) => r.length === rows[0].length && r.length > 0)) return { t: "table", title, rows };
  }
  const d = x.data as Record<string, unknown> | undefined;
  if (x.t === "chart" && d && CHARTS.includes(x.kind as ChartKind)) {
    const labels = list(d.labels, 60).map((l) => str(l, 60));
    const series = list(d.series, 8).map((s: { name?: unknown; values?: unknown }) => ({ name: str(s?.name, 60), values: labels.map((_, i) => { const v = (s?.values as unknown[] | undefined)?.[i]; return typeof v === "number" && Number.isFinite(v) ? v : null; }) }));
    if (labels.length && series.length && series.some((s) => s.values.some((v) => v !== null))) return { t: "chart", title, kind: x.kind as ChartKind, data: { x: str(d.x, 60), labels, series, unit: str(d.unit, 20) } };
  }
}

export function readSlide(raw: unknown): Slide | null {
  const x = raw as Record<string, unknown> | null;
  const id = str(x?.id, 160);
  if (!x || !id) return null;
  const pic = readPic(x.pic as Record<string, unknown>);
  const look = LOOKS.includes(x.look as SlideLook) ? (x.look as SlideLook) : "text";
  return {
    id, base: str(x.base, 20), look: look === "pic" && !pic ? "text" : look, title: str(x.title, 160),
    lines: list(x.lines, 10).map((l) => str(l, 240)), script: str(x.script, 3000), who: str(x.who, 40), ...(pic ? { pic } : {}),
  };
}

export function readDeck(raw: unknown): Deck | null {
  let x = raw as Record<string, unknown> | null;
  if (typeof raw === "string")
    try {
      x = JSON.parse(raw);
    } catch {
      return null;
    }
  if (!x || !Array.isArray(x.slides)) return null;
  const seen = new Set<string>();
  const slides = x.slides.slice(0, 40).map(readSlide).filter((s): s is Slide => !!s && !seen.has(s.id) && !!seen.add(s.id));
  return {
    theme: THEME_IDS.includes(x.theme as ThemeId) ? (x.theme as ThemeId) : "sky",
    minutes: TALK_MINUTES.includes(x.minutes as number) ? (x.minutes as number) : 5,
    slides, cut: list(x.cut, 60).map((c) => str(c, 160)).filter(Boolean),
  };
}

export function readPatch(raw: unknown): Patch {
  const x = (raw ?? {}) as Record<string, unknown>;
  const ids = (v: unknown) => list(v, 60).map((c) => str(c, 160)).filter(Boolean);
  return {
    ...(Array.isArray(x.set) && { set: list(x.set, 40).map(readSlide).filter((s): s is Slide => !!s) }),
    ...(Array.isArray(x.order) && { order: ids(x.order) }),
    ...(Array.isArray(x.drop) && { drop: ids(x.drop) }),
    ...(Array.isArray(x.cut) && { cut: ids(x.cut) }),
    ...(THEME_IDS.includes(x.theme as ThemeId) && { theme: x.theme as ThemeId }),
    ...(TALK_MINUTES.includes(x.minutes as number) && { minutes: x.minutes as number }),
  };
}
