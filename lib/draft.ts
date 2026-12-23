import { diffArrays } from "diff";
import { blocksOf, tableText } from "./blocks";
import { headingLines } from "./docView";
import { applyEdits, findGaps, type Edit } from "./gaps";
import { OURS } from "./request";
import { numbersIn } from "./spoken";

/*
 * 쓰던 AI에게 받아 온 글을 우리 문서의 칸에 나눠 넣는다.
 * 소제목이 같거나 뜻이 같은 칸끼리 맞추고, 답이 없는 칸과 우리 표·사진은 그대로 둔다.
 */

/* ---------- 소제목 견주기 ---------- */

/** 앞의 기호와 번호를 뗀 소제목: "■ 2. 탐구 방법" → "탐구 방법" */
const plain = (s: string) =>
  s.replace(/^[\s#*■□●◆▶※]*(?:\(?\d{1,2}[.)](?!\d)|[①-⑳]|[가-하][.)]|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]{1,4}\.|(?:슬라이드|slide)\s*\d+\s*[:.–-]?|\d{1,2}장\s*[:.–-]?)?\s*/i, "").trim();
/** 견줄 때 쓰는 소제목: "## 2. 탐구 방법 (200자 이내)" → "탐구방법" */
const bare = (s: string) => {
  const t = plain(s);
  const word = (x: string) => x.replace(/[^가-힣A-Za-z0-9]/g, "").toLowerCase();
  return word(t.replace(/\([^()]*\)/g, "")) || word(t);
};

/** 이름이 달라도 같은 칸인 것들. AI는 "탐구 동기"라고 쓰고, 양식에는 "왜 궁금했나"라고 적혀 있다 */
const NAME = /제목|주제/;
const TOPICS = [
  NAME, /동기|계기|서론|시작했|궁금했|고른 까닭|선정|(?<!이론적? ?)배경/, /가설|질문|목적|목표/, /이론|선행|이미 알려진|개념|원리/, /방법|과정|절차|설계|어떻게 알아봤/, /준비물|재료|도구/, /변인|변수/,
  /결과(?! ?해석)|알아낸|분석|데이터/, /해석|고찰|논의|내 생각/, /결론|맺음|마무리|내 생각/, /한계|제언|후속|보완|더 (알아|해|찾)|다음에/, /느낀|배우고|배운 ?점|알게 된|소감|달라|성찰|변화/,
  /참고|출처|문헌|reference|citation|source/i, /역할|맡은/, /진로|전공/, /요약|줄거리|핵심 내용/,
];
/** 괄호 안의 설명은 안 본다 */
const topicsOf = (h: string) => TOPICS.filter((re) => re.test(h.replace(/\([^()]*\)/g, "")));
/** 두 소제목이 얼마나 같은 칸인지. 0이면 다른 칸 */
function likeness(got: string, head: string): number {
  const a = topicsOf(got);
  const b = topicsOf(head);
  const both = b.filter((t) => a.includes(t));
  return both.length && both.reduce((n, t) => n + (t === NAME ? 1 : 2), 0) - (b.length - both.length) / 2;
}

/* ---------- 받은 글 다듬고 나누기 ---------- */

/** 인사말, 굵은 글씨 표시, 이모지, 구분선을 걷어 내고 표는 우리 모양으로 */
export function cleanDraft(raw: string): string {
  let t = raw.replace(/\r\n?/g, "\n").replace(/[\u200b\ufeff]/g, "").replace(/\u00a0/g, " ").replace(/^\s*```[a-z]*\n([\s\S]*?)\n```\s*$/, "$1");
  const left = findGaps(t, "free").find((g) => g.id === "left");
  if (left?.cuts) t = applyEdits(t, left.cuts.map(([a, b]) => [a, b, ""]));
  const lines = t.split("\n");
  // 큰 소제목만 소제목으로 둔다. 그 아래 작은 제목은 그냥 한 줄
  const depth = lines.map((l) => l.match(/^\s*(#{1,6})\s+\S/)?.[1].length ?? 0);
  const main = [1, 2, 3, 4, 5, 6].find((d) => depth.filter((x) => x === d).length > 1) ?? 6;
  for (const b of blocksOf(t).reverse())
    if (b.t === "table" && lines.slice(b.from, b.to + 1).some((l) => /^\s*\|/.test(l))) lines.splice(b.from, b.to - b.from + 1, ...tableText(b).split("\n"));
  return lines
    .map((l) => l.replace(/^\s*(#{1,6})\s+/, (_, d: string) => (d.length > main ? "" : "■ ")).replace(/^(\s*)[*•]\s+/, "$1- ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** 맨 위에 적힌 글 전체의 제목 줄. 문서에 제목이 따로 있어서 글에는 안 넣는다 */
function titleLine(draft: string, heads: string[]): string {
  const [top, ...rest] = draft.split("\n");
  const t = plain(top);
  if (!rest.join("").trim() || top.length > 60 || /[다요][.!?]?$|[.!:]$|^\s*[(\d[-]/.test(top) || heads.some((h) => bare(h) === bare(top))) return "";
  return t.length > 14 || !topicsOf(t).length ? top : "";
}

type Part = { head: number; body: string }; // head: 몇째 소제목. -1 은 첫 소제목 앞

/** 받은 글을 우리 소제목마다 나눈다. known: 받은 글의 소제목 가운데 우리 칸을 찾은 몫 (0~1) */
function split(draft: string, heads: string[]): { parts: Part[]; known: number } {
  const keys = heads.map(bare);
  const lines = draft.split("\n");
  const titles = headingLines(draft);
  const next = (n: number) => lines.slice(n + 1).find((l) => l.trim())?.trim() ?? "";
  /** 기호 없는 소제목일 수도 있는 줄 */
  const maybe = (n: number) => /^[^.!?\t]{2,40}:?$/.test(lines[n].trim()) && !/^\s*(\(?\d{1,2}[.)]|[①-⑳]|[가-하][.)]|[-•*])\s/.test(lines[n]);
  const exact = (n: number) => (bare(lines[n]) && lines[n].length < 120 && (titles.has(n) || maybe(n)) ? keys.indexOf(bare(lines[n])) : -1);
  const taken = new Set(lines.map((_, n) => exact(n)));
  const alike = (title: string, now: number) => {
    const like = heads.map((h, i) => (taken.has(i) && i !== now ? 0 : likeness(title, h)));
    const best = Math.max(...like, 0);
    return best > 0 && like[now] !== best ? like.indexOf(best) : -1;
  };
  const parts: Part[] = [{ head: -1, body: "" }];
  let other = ""; // 우리 양식에 없는 소제목 아래면 그 이름
  let hit = 0;
  let miss = 0;
  lines.forEach((l, n) => {
    const now = parts[parts.length - 1];
    const k = bare(l);
    let i = exact(n);
    if (i < 0 && titles.has(n) && k.length > 1) i = keys.findIndex((x) => x.length > 1 && (x.startsWith(k) || k.startsWith(x)));
    if (i < 0 && (titles.has(n) || (maybe(n) && l.trim().length <= 24 && !lines[n - 1]?.trim() && /[다요까음함임됨][.!]|^[-\d]|\t/.test(next(n))))) i = alike(plain(l), now.head);
    if (i >= 0) {
      parts.push({ head: i, body: "" });
      other = "";
      hit++;
      return;
    }
    // "가설: 소금물이 진하면 …"처럼 한 줄에 쓴 것. "본론" 아래의 "- 조사 방법: …"도 그 칸으로
    const m = l.match(/^\s*(?:-\s*)?([^:：]{2,40})[:：]\s*(\S.*)$/);
    const j = !m ? -1 : keys.indexOf(bare(m[1])) >= 0 ? keys.indexOf(bare(m[1])) : /본론|본문|내용/.test(other) && m[1].length <= 14 ? alike(m[1], now.head) : -1;
    if (j >= 0) {
      if (j !== now.head) parts.push({ head: j, body: "" });
      parts[parts.length - 1].body += m![2] + "\n";
    } else if (titles.has(n) && !l.trim().startsWith("[")) {
      other = plain(l);
      miss++;
      now.body += `■ ${other}\n`; // 우리 양식에 없는 소제목은 앞 칸 아래에 그대로
    } else now.body += l + "\n";
  });
  const tidy = (s: string) => s.replace(/^■ .*\n+(?=■ |$(?![\s\S]))/gm, "").trim(); // 아래에 글이 없는 소제목
  return { parts: parts.map((p) => ({ ...p, body: tidy(p.body) })), known: hit / (hit + miss || 1) };
}

/* ---------- 넣기 ---------- */

const BLANK_ONLY = /^(\[[^\]\n]*\]|\([^()\n]*(없음|아직|비어)[^()\n]*\))\.?$/;
const cellsOf = (rows: string[][]) => new Set(rows.flat().map((c) => c.replace(/\s/g, "")).filter(Boolean));

/** 우리 칸에 있던 표와 사진이 받은 글에 없으면 되살린다 */
function keepBlocks(old: string, next: string): string {
  const now = blocksOf(next);
  const lines = old.split("\n");
  const lost = blocksOf(old).filter((b) => {
    if (b.t === "photo") return !now.some((x) => x.t === "photo" && x.name === b.name);
    const mine = cellsOf(b.rows);
    return !now.some((x) => x.t === "table" && [...cellsOf(x.rows)].filter((c) => mine.has(c)).length > mine.size / 2);
  });
  return [next, ...lost.map((b) => lines.slice(b.from, b.to + 1).join("\n"))].filter(Boolean).join("\n");
}

/** 어디에 넣을지. split: 같은 소제목끼리 나눠서, all: 글 전체를 바꿔서, end: 글 끝에, 숫자: 몇째 칸에 */
export type Where = "split" | "all" | "end" | number;
export type Placed = {
  text: string;
  edits: Edit[];
  got: string[]; // 글이 들어간 칸
  heads: string[]; // 고를 수 있는 칸
  can: boolean; // 나눠 넣을 수 있는지
  where: Where;
};

export function placeDraft(now: string, raw: string, pick?: Where): Placed {
  let draft = cleanDraft(raw);
  const lines = now.split("\n");
  const all = [...headingLines(now)].sort((a, b) => a - b);
  const at = all.filter((i) => !OURS.test(lines[i]));
  const heads = at.map((i) => lines[i].trim());
  const from: number[] = [];
  lines.reduce((n, l, i) => ((from[i] = n), n + l.length + 1), 0);
  /** 그 칸의 글이 있는 자리 */
  const region = (k: number): [number, number] => {
    const next = all.find((i) => i > at[k]);
    return [Math.min(now.length, from[at[k]] + lines[at[k]].length + 1), next === undefined ? now.length : from[next]];
  };
  const own = (k: number) => now.slice(...region(k)).trim();

  const title = titleLine(draft, heads);
  draft = draft.slice(title.length).trim();
  const { parts, known } = split(draft, heads);
  const can = parts.some((p) => p.head >= 0);
  const empty = heads.findIndex((_, k) => !own(k));
  const where = (typeof pick === "number" && !heads[pick] ? undefined : pick) ?? (can && known >= 0.5 ? "split" : !heads.length || can || headingLines(draft).size > 1 ? "all" : empty < 0 ? "end" : empty);

  const edits: Edit[] = [];
  const got: string[] = [];
  const fill = (k: number, body: string) => {
    const [a, b] = region(k);
    const old = own(k);
    if (!body || (BLANK_ONLY.test(body) && (old || body.length < 40))) return; // 비어 있던 칸은 빈 곳 찾기가 더 잘 묻는다
    let next = keepBlocks(old, body);
    if (/참고|출처/.test(heads[k])) next = [next, ...old.split("\n").filter((l) => l.trim() && !next.includes(l.trim()))].join("\n");
    if (next === old) return;
    edits.push([a, b, (a > 0 && now[a - 1] !== "\n" ? "\n" : "") + next + (b < now.length ? "\n\n" : "\n")]);
    got.push(heads[k]);
  };
  if (!draft) return { text: now, edits, got, heads, can, where };
  if (where === "all") edits.push([0, now.length, keepBlocks(now, draft) + "\n"]);
  else if (where === "end") {
    const end = now.trimEnd().length;
    edits.push([end, now.length, (end ? "\n\n" : "") + draft + "\n"]);
  } else if (typeof where === "number") fill(where, draft);
  else {
    const bodyOf = (k: number) => parts.filter((p) => p.head === k && p.body).map((p) => p.body).join("\n");
    for (const k of heads.keys()) fill(k, bodyOf(k));
    // 받은 글의 제목은 비어 있는 제목 칸에
    const name = plain(title).replace(/\s*(실험|탐구|주제|독서|수행평가|활동|교과 연계)*\s*(보고서|초안|기록|자료|대본)$/, "");
    const k = heads.findIndex((h, i) => topicsOf(h)[0] === NAME && topicsOf(h).length === 1 && !own(i) && !got.includes(h));
    if (k >= 0 && name.length >= 8) fill(k, name);
    // 첫 소제목 앞에 온 글. 우리 양식이 제목 칸으로 시작하면 그 칸 다음에 넣는다
    const top = topicsOf(heads[0])[0] === NAME ? region(0)[1] : from[all[0]];
    const gap = top ? "\n".repeat(Math.max(0, 2 - now.slice(0, top).match(/\n*$/)![0].length)) : "";
    if (parts[0].body) edits.push([top, top, gap + parts[0].body + "\n\n"]);
  }
  edits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { text: applyEdits(now, edits), edits, got, heads, can, where };
}

/** 바뀌지 않은 낱말은 건드리지 않게 잘게 나눈다. 그래야 원래 쓴 사람의 글로 남는다 */
export function fineEdits(now: string, edits: Edit[]): Edit[] {
  const words = (s: string) => s.split(/(?<=\s)/);
  return edits.flatMap(([from, to, next]) => {
    const parts = diffArrays(words(now.slice(from, to)), words(next), { timeout: 300 });
    if (!parts) return [[from, to, next]]; // 너무 길고 다 다르면 통째로
    const out: Edit[] = [];
    let at = from;
    let open = false; // 앞 조각과 이어지는 변화인지
    for (const p of parts) {
      const s = p.value.join("");
      if (p.added || p.removed) {
        if (!open) out.push([at, at, ""]);
        open = true;
        if (p.added) out[out.length - 1][2] += s;
        else out[out.length - 1][1] += s.length;
      } else open = false;
      if (!p.added) at += s.length;
    }
    return out;
  });
}

/** 우리 글에 있었는데 받은 글에서 사라진 숫자들 */
export function lostNumbers(before: string, after: string): string[] {
  const have = new Set(numbersIn(after).map((n) => n.value));
  return [...new Set(numbersIn(before).filter((n) => n.unit && Number(n.value) > 1 && !have.has(n.value)).map((n) => n.text))];
}
