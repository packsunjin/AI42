import { DARK, LIGHT, type ChartTheme } from "./chartDraw";
import type { Slide, SlidePic, ThemeId } from "./deck";
import { charWidth } from "./fontWidths";
import { litAt, placeSky, skyFor } from "./stars";

/*
 * 발표 한 장의 모양. 1280 × 720 안에 글, 그림, 표, 별을 어디에 얼마나 크게 놓을지 정한다.
 * 화면(SlideView)과 PPT 파일(pptx)이 이 결과를 그대로 그려서 둘이 똑같다.
 */

export const W = 1280;
export const H = 720;
const X = 88; // 왼쪽 여백
const FULL = W - X * 2;
const FLOOR = 604; // 아래 별자리와 겹치지 않는 끝

export type Ink = "ink" | "ink2" | "accent";
export type Run = { text: string; color?: Ink; size?: number };
export type TextItem = {
  t: "text"; role: "title" | "body" | "note";
  x: number; y: number; w: number; h: number;
  size: number; line: number; color: Ink; bold?: boolean; align?: "center" | "right"; anchor?: "mid" | "bottom";
  paras: Run[][]; dots?: boolean; gap?: number; mark?: boolean; // dots: 글머리 점, gap: 문단 사이, mark: 형광펜
};
export type Item =
  | TextItem
  | { t: "pic"; x: number; y: number; w: number; h: number; pic: Exclude<SlidePic, { t: "table" }>; zoom: number }
  | { t: "table"; x: number; y: number; cols: number[]; rowH: number; rows: string[][]; size: number; num: boolean[] }
  | { t: "dot"; x: number; y: number; r: number; on: boolean }
  | { t: "line"; x1: number; y1: number; x2: number; y2: number; on: boolean; w: number };

export type Theme = { id: ThemeId; name: string; dark: boolean; bg: string; ink: string; ink2: string; accent: string; mark?: string; art: boolean; chart: ChartTheme };
const dark = (surface: string, grid: string, base: string, ink: string, ink2: string): ChartTheme => ({ ...DARK, surface, grid, base, ink, ink2, clear: true });
export const THEMES: Theme[] = [
  { id: "sky", name: "하늘", dark: true, bg: "#0e1138", ink: "#ffffff", ink2: "#b9c1e6", accent: "#a8bbff", art: true, chart: dark("#0e1138", "#2b3168", "#5a64a8", "#ffffff", "#b9c1e6") },
  { id: "paper", name: "종이", dark: false, bg: "#ffffff", ink: "#16181d", ink2: "#5b606b", accent: "#2f55d4", art: false, chart: { ...LIGHT, clear: true } },
  { id: "board", name: "칠판", dark: true, bg: "#1f3d36", ink: "#f5f3ea", ink2: "#b9cbc2", accent: "#ffd75e", art: true, chart: dark("#1f3d36", "#35574e", "#6f8f85", "#f5f3ea", "#b9cbc2") },
  { id: "grid", name: "모눈", dark: false, bg: "#fbfcff", ink: "#1d2433", ink2: "#5a6478", accent: "#d2322f", art: true, chart: { ...LIGHT, clear: true, surface: "#fbfcff" } },
  { id: "marker", name: "형광펜", dark: false, bg: "#ffffff", ink: "#1a1a1a", ink2: "#5c5c5c", accent: "#1a1a1a", mark: "#fff06a", art: false, chart: { ...LIGHT, clear: true } },
];
export const themeOf = (id: ThemeId) => THEMES.find((t) => t.id === id) ?? THEMES[0];

/* ---------- 글자 크기 맞추기 ---------- */

/** 맑은 고딕은 화면 글꼴보다 조금 넓다. 넉넉하게 잡아야 PPT에서 줄이 넘치지 않는다 */
const widthOf = (s: string, size: number, bold: boolean) => [...s].reduce((n, ch) => n + charWidth(ch, bold ? "bold" : "gothic"), 0) * size * 1.08;

/** 이 폭에 놓으면 몇 줄이 되는지. 낱말은 자르지 않는다 */
export function rowsIn(text: string, w: number, size: number, bold = false): number {
  let rows = 1;
  let at = 0;
  const space = widthOf(" ", size, bold);
  for (const word of text.split(/\s+/)) {
    const len = widthOf(word, size, bold);
    if (at && at + space + len > w) {
      rows++;
      at = 0;
    }
    if (len > w) {
      rows += Math.ceil(len / w) - 1;
      at = len % w;
    } else at += (at ? space : 0) + len;
  }
  return rows;
}

/** 다 들어가는 가장 큰 글자 크기 */
function fit(paras: string[], w: number, h: number, sizes: number[], o: { bold?: boolean; line?: number; gap?: number } = {}) {
  const line = o.line ?? 1.4;
  let out = { size: 0, h: 0, rows: 0, over: false };
  for (const size of sizes) {
    const rows = paras.reduce((n, p) => n + rowsIn(p, w, size, o.bold), 0);
    out = { size, rows, h: rows * size * line + (paras.length - 1) * (o.gap ?? 0) * size, over: false };
    if (out.h <= h) return out;
  }
  return { ...out, over: true };
}

/** 28 (PPT 로 21포인트) 보다 작으면 뒤에 앉은 사람은 읽기 어렵다 */
const small = (f: { size: number; over: boolean }) => f.over || f.size < 28;

const text = (role: TextItem["role"], x: number, y: number, w: number, h: number, size: number, paras: Run[][], more: Partial<TextItem> = {}): TextItem => ({ t: "text", role, x, y, w, h, size, line: 1.4, color: "ink", paras, ...more });
const plain = (lines: string[]): Run[][] => lines.map((l) => [{ text: l }]);

/** 줄마다 숫자 하나를 눈에 띄게: "발아율이 [95%]에서 …" */
const VALUE = /(?:약 )?\d[\d,.]*\s?(?:%p?|℃|배|점|mV|V|mA|A|kg|g|mg|mL|L|cm|mm|m|km|초|분|시간|명|개|원)(?![가-힣]*[A-Za-z])/;
const lit = (line: string): Run[] => {
  const m = line.match(VALUE);
  return m ? [{ text: line.slice(0, m.index) }, { text: m[0], color: "accent" as const }, { text: line.slice(m.index! + m[0].length) }].filter((r) => r.text) : [{ text: line }];
};

/* ---------- 별자리 ---------- */

/** 지금까지 켜진 별과 이어진 선. big: 첫 장과 끝 장의 큰 별자리 */
function stars(n: number, total: number, box: [number, number, number, number], big: boolean): Item[] {
  const c = skyFor(total);
  const spots = placeSky(c, ...box);
  const on = litAt(c, n, total);
  const r = (mag: number) => Math.max(big ? 2.4 : 1.1, (5.4 - mag) * (big ? 1.7 : 0.75));
  const lines = c.lines.flatMap(([a, b]): Item[] => {
    const lit = a < on && b < on;
    if (!lit && !big) return [];
    const [p, q] = [spots[a], spots[b]];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const cut = (mag: number) => Math.min(len * 0.3, r(mag) + (big ? 9 : 2)); // 별에 닿기 전에 멈춘다
    const [i, j] = [cut(p.mag) / len, 1 - cut(q.mag) / len];
    return [{ t: "line", x1: p.x + (q.x - p.x) * i, y1: p.y + (q.y - p.y) * i, x2: p.x + (q.x - p.x) * j, y2: p.y + (q.y - p.y) * j, on: lit, w: big ? 1.6 : 1.2 }];
  });
  return [...lines, ...spots.map((s, i): Item => ({ t: "dot", x: s.x, y: s.y, r: r(s.mag), on: i < on }))];
}

/* ---------- 한 장 ---------- */

export type LaidOut = { items: Item[]; tight: boolean }; // tight: 글이 많아서 뒤에서는 읽기 어렵다

export function layoutOf(s: Slide, o: { n: number; total: number; theme: Theme; sizeOf?: (name: string) => { w: number; h: number } | undefined; made?: boolean }): LaidOut {
  const items: Item[] = [];
  let tight = false;
  const lines = s.lines.map((l) => l.trim()).filter(Boolean);

  if (s.look === "title" || s.look === "end") {
    items.push(...stars(o.n, o.total, s.look === "title" ? [842, 96, 360, 500] : [800, 100, 400, 480], true));
    const f = fit([s.title], 700, 330, [76, 68, 60, 54, 48, 42], { bold: true, line: 1.28 });
    items.push(text("title", X, 96, 700, 330, f.size, plain([s.title]), { bold: true, line: 1.28, anchor: "bottom", mark: !!o.theme.mark }));
    if (lines.length) {
      const g = fit(lines, 700, 170, [30, 27, 24, 21], { gap: 0.25 });
      items.push(text("body", X, 456, 700, 170, g.size, plain(lines), { color: "ink2", gap: g.size * 0.25 }));
      tight = g.over;
    }
    if (s.look === "end" && o.made) items.push(text("note", X, 652, 500, 24, 16, plain(["글자리로 만들었어요"]), { color: "ink2" }));
    return { items, tight: tight || f.over };
  }

  const t = fit([s.title], FULL, 128, [48, 44, 40, 36], { bold: true, line: 1.28 });
  items.push(text("title", X, 72, FULL, t.h, t.size, plain([s.title]), { bold: true, line: 1.28, mark: !!o.theme.mark }));
  const top = 72 + t.h + 46;
  const room = FLOOR - top;
  const strong = !/^(why|ask|how|limit|refs)/.test(s.id);

  if (s.look === "big" && lines.length) {
    // 숫자는 크게, 단위는 작게
    const parts = lines[0].split(/(\d[\d,.]*)/).filter(Boolean);
    const rest = lines.slice(1);
    let size = 210;
    const wide = (z: number) => parts.reduce((n, p) => n + widthOf(p, /^\d/.test(p) ? z : z * 0.5, true), 0);
    while (size > 60 && (wide(size) > FULL || size * 1.2 > room - (rest.length ? 130 : 0))) size -= 6;
    const f = fit(rest, FULL, room - size * 1.2 - 20, [40, 36, 32, 28, 24], { gap: 0.35 });
    const y = top + Math.max(0, (room - size * 1.2 - f.h - 20) * 0.4);
    items.push(text("body", X, y, FULL, size * 1.2, size, [parts.map((p) => ({ text: p, color: "accent", size: /^\d/.test(p) ? size : size * 0.5 }))], { bold: true, line: 1.2 }));
    if (rest.length) items.push(text("body", X, y + size * 1.2 + 20, FULL, f.h, f.size, plain(rest), { gap: f.size * 0.35 }));
    tight = rest.length > 0 && small(f);
  } else if (s.look === "steps" && lines.length > 1) {
    // 차례를 별자리처럼 잇는다
    const rowH = Math.min(112, room / lines.length);
    const at = lines.map((_, i) => ({ x: X + 12 + [0, 30, 8, 38, 14, 34][i % 6], y: top + rowH * (i + 0.5) }));
    const f = [40, 36, 32, 28, 25, 22].map((size) => ({ size, ok: lines.every((l) => rowsIn(l, FULL - 92, size) * size * 1.3 <= rowH * 0.94) }));
    const size = (f.find((x) => x.ok) ?? f[f.length - 1]).size;
    tight = small({ size, over: !f.some((x) => x.ok) });
    at.slice(1).forEach((q, i) => {
      const p = at[i];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      const k = 17 / len;
      items.push({ t: "line", x1: p.x + (q.x - p.x) * k, y1: p.y + (q.y - p.y) * k, x2: q.x - (q.x - p.x) * k, y2: q.y - (q.y - p.y) * k, on: true, w: 2 });
    });
    at.forEach((p) => items.push({ t: "dot", x: p.x, y: p.y, r: 7, on: true }));
    lines.forEach((l, i) => items.push(text("body", X + 92, top + rowH * i, FULL - 92, rowH, size, plain([l]), { anchor: "mid", line: 1.3 })));
  } else if (s.look === "pic" && s.pic) {
    tight = picture(s, s.pic, lines, top, room, items, o.sizeOf);
  } else if (s.look === "refs") {
    const f = fit(lines, FULL - 30, room, [28, 26, 24, 22, 20, 18], { gap: 0.55 });
    items.push(text("body", X, top, FULL, f.h, f.size, plain(lines), { dots: true, gap: f.size * 0.55 }));
    tight = f.over;
  } else if (lines.length === 1) {
    // 한 마디면 크게
    const f = fit(lines, FULL, room * 0.8, [64, 58, 52, 46, 40, 34, 28], { bold: true, line: 1.35 });
    items.push(text("body", X, top + (room - f.h) * 0.36, FULL, f.h, f.size, [strong ? lit(lines[0]) : [{ text: lines[0] }]], { bold: true, line: 1.35 }));
    tight = f.over;
  } else if (lines.length) {
    const flow = lines[0].split(/\s*→\s*/).filter(Boolean);
    let [y, left] = [top, lines];
    if (flow.length > 1 && flow.length < 4 && lines.length < 5) {
      // 까닭 → 결과: 별 둘을 선으로 잇고 그 아래에 말을 적는다
      const w = (FULL - 56 * (flow.length - 1)) / flow.length;
      const f = fit([flow.reduce((a, b) => (rowsIn(a, w, 40, true) >= rowsIn(b, w, 40, true) ? a : b))], w, room * 0.52 - 40, [44, 40, 36, 33, 30, 27], { bold: true, line: 1.32 });
      flow.forEach((part, i) => {
        const x = X + i * (w + 56);
        if (i) items.push({ t: "line", x1: x - w - 56 + 34, y1: top + 14, x2: x - 14, y2: top + 14, on: true, w: 2 });
      });
      flow.forEach((_, i) => items.push({ t: "dot", x: X + 10 + i * (w + 56), y: top + 14, r: 9, on: true }));
      flow.forEach((part, i) => items.push(text("body", X + i * (w + 56), top + 44, w, f.h, f.size, plain([part]), { bold: true, line: 1.32 })));
      y = top + 44 + f.h + 44;
      left = lines.slice(1);
      tight = small(f);
    }
    if (left.length) {
      const space = FLOOR - y;
      const f = fit(left, FULL - 40, space, (left === lines ? [48, 45] : []).concat([42, 39, 36, 33, 30, 27, 24]), { gap: 0.55 });
      const gap = Math.min(48, Math.max(f.size * 0.55, (space * 0.84 - f.rows * f.size * 1.4) / Math.max(1, left.length - 1)));
      const h = f.rows * f.size * 1.4 + gap * (left.length - 1);
      items.push(text("body", X, y + (left === lines ? Math.max(0, space - h) * 0.14 : 0), FULL, h, f.size, strong ? left.map(lit) : plain(left), { dots: true, gap }));
      tight ||= small(f);
    }
  }

  items.push(...stars(o.n, o.total, [W - X - 104, 622, 104, 60], false));
  items.push(text("note", W - X - 204, 640, 84, 26, 18, plain([`${o.n + 1} / ${o.total}`]), { color: "ink2", align: "right" }));
  return { items, tight };
}

function picture(s: Slide, pic: SlidePic, lines: string[], top: number, room: number, items: Item[], sizeOf?: (name: string) => { w: number; h: number } | undefined): boolean {
  if (pic.t === "table") {
    const { rows } = pic;
    const cols = rows[0].map((_, i) => i);
    const below = lines.length ? fit(lines, FULL, 90, [30, 27, 24], { gap: 0.3 }) : { size: 0, h: 0, over: false };
    const space = room - (below.h ? below.h + 26 : 0);
    const rowH = Math.min(62, space / rows.length);
    const need = (size: number) => cols.map((c) => Math.max(...rows.map((r, i) => widthOf(r[c], size, i === 0))) + size * 1.6);
    const size = [30, 28, 26, 24, 22, 20, 18, 16].find((z) => z * 1.5 <= rowH && need(z).reduce((a, b) => a + b, 0) <= FULL) ?? 16;
    const w = need(size);
    const sum = w.reduce((a, b) => a + b, 0);
    const k = Math.min(FULL, Math.max(sum, Math.min(FULL, 230 * cols.length))) / sum;
    const num = cols.map((c) => rows.slice(1).filter((r) => /^[약\s\d.,%±+-]+/.test(r[c]) && /\d/.test(r[c])).length > (rows.length - 1) / 2);
    items.push({ t: "table", x: X, y: top, cols: w.map((v) => v * k), rowH, rows, size, num });
    if (below.h) items.push(text("body", X, top + rowH * rows.length + 26, FULL, below.h, below.size, lines.map(lit), { gap: below.size * 0.3 }));
    return size < 20 || below.over;
  }

  // 글은 왼쪽, 그림은 오른쪽. 글이 없거나 그래프에 칸이 많으면 그림을 넓게
  const chart = pic.t === "chart";
  const side = lines.length > 0 && !(chart && pic.data.labels.length > 9);
  const left = side ? (chart ? 312 : 430) : 0;
  let [x, w, h] = [X + left + (left ? 36 : 0), FULL - left - (left ? 36 : 0), room];
  let tight = false;
  if (side) {
    const values = chart && /\d/.test(lines[0]) && rowsIn(lines[0], left, 40, true) <= 2;
    if (values) {
      const size = [64, 58, 52, 46, 40].find((z) => rowsIn(lines[0], left, z, true) === 1) ?? [54, 48, 42, 36].find((z) => rowsIn(lines[0], left, z, true) === 2) ?? 36;
      const tall = rowsIn(lines[0], left, size, true) * size * 1.25;
      const f = fit(lines.slice(1), left, room - tall - 20, [30, 27, 24, 21], { gap: 0.4 });
      items.push(text("body", X, top + 6, left, tall, size, [[{ text: lines[0], color: "accent" }]], { bold: true, line: 1.25 }));
      if (lines.length > 1) items.push(text("body", X, top + tall + 20, left, f.h, f.size, plain(lines.slice(1)), { color: "ink2", gap: f.size * 0.4 }));
      tight = f.over;
    } else {
      const f = fit(lines, left, room, [36, 33, 30, 27, 24, 21], { gap: 0.6 });
      items.push(text("body", X, top, left, f.h, f.size, lines.map(lit), { gap: f.size * 0.6 }));
      tight = f.over;
    }
  } else if (lines.length) {
    const f = fit(lines, FULL, 80, [30, 27, 24], { gap: 0.3 });
    items.push(text("body", X, top - 14, FULL, f.h, f.size, lines.map(lit), { gap: f.size * 0.3 }));
    [h, tight] = [room - f.h - 4, f.over];
    top += f.h + 4;
  }
  if (pic.t === "photo") {
    const real = sizeOf?.(pic.name) ?? { w: 4, h: 3 };
    const k = Math.min(w / real.w, (h + (side ? 20 : 8)) / real.h);
    x += side ? w - real.w * k : (w - real.w * k) / 2;
    [w, h] = [real.w * k, real.h * k];
  } else if (pic.kind === "띠") h = Math.min(h, (110 + 90 * pic.data.series.length) * 1.5);
  items.push({ t: "pic", x, y: top, w, h, pic, zoom: chart ? (side ? 1.32 : 1.2) : 1 });
  return tight;
}
