import { charWidth, type Face } from "./fontWidths";
import { captionOf, columnShares, coverLines, names, type Cover, type Paper, type PaperBlock } from "./paper";

/*
 * 완성본의 모양. 글자·문단 모양(looksOf)과 놓는 차례(flowOf)를 한글·워드·PDF·화면이 같이 써서 어디서 열어도 같게 나온다.
 * pagesOf 는 A4 쪽에 실제로 놓아 본다 (화면의 쪽 보기와 PDF). 길이는 모두 pt.
 */

export type Look = {
  name: string; size: number; gothic?: boolean; bold?: boolean;
  align?: "both" | "left" | "center" | "right"; before?: number; after?: number; line: number;
  left?: number; first?: number; // 왼쪽 여백, 첫 줄 들여쓰기 (음수면 내어쓰기)
  keep?: boolean; // 다음 것과 같은 쪽에
  level?: number; // 제목 단계
};
export type LookId = keyof ReturnType<typeof looksOf>;

export function looksOf(c: Cover) {
  const s = c.size;
  const looks = {
    body: { name: "바탕글", size: s, align: "both", first: s, line: 1.7 },
    dot: { name: "보고서 목록", size: s, align: "both", left: s, first: -s, line: 1.7 },
    step: { name: "보고서 순서", size: s, align: "both", left: s * 1.4, first: -s * 1.4, line: 1.7 },
    ref: { name: "참고 자료", size: s, align: "left", left: s * 1.8, first: -s * 1.8, line: 1.7 },
    h1: { name: "큰 제목", size: s + 3, gothic: true, bold: true, before: 15, after: 5, line: 1.5, keep: true, level: 0 },
    h2: { name: "작은 제목", size: s + 1, gothic: true, bold: true, before: 8, after: 2.5, line: 1.5, keep: true, level: 1 },
    title: { name: "보고서 제목", size: 20, gothic: true, bold: true, align: "center", after: 4, line: 1.4 },
    cover: { name: "표지 제목", size: 26, gothic: true, bold: true, align: "center", before: 150, after: 8, line: 1.5 },
    sub: { name: "부제", size: 13, gothic: true, align: "center", after: 4, line: 1.6 },
    info: { name: "제출 정보", size: 10, gothic: true, align: "right", line: 1.6 },
    over: { name: "표 이름", size: s - 1.5, gothic: true, align: "center", before: 9, after: 3, line: 1.4, keep: true },
    under: { name: "그림 이름", size: s - 1.5, gothic: true, align: "center", before: 3, after: 10, line: 1.4 },
    fig: { name: "그림", size: s, align: "center", before: 8, line: 1, keep: true },
    cell: { name: "표 글자", size: s - 1, align: "center", line: 1.3 },
    cellLeft: { name: "표 글자 왼쪽", size: s - 1, align: "left", line: 1.3 },
    head: { name: "표 머리", size: s - 1, gothic: true, bold: true, align: "center", line: 1.3 },
    gap: { name: "빈 줄", size: 5, line: 2 },
    page: { name: "쪽 번호", size: 9, gothic: true, align: "center", line: 1.4 },
  } satisfies Record<string, Look>;
  return looks as { [K in keyof typeof looks]: Look };
}

export type Flow =
  | { t: "text"; look: LookId; text: string; section?: number }
  | { t: "table"; rows: string[][]; left: boolean[]; shares: number[]; width: number; side: boolean } // side: 첫 칸이 머리
  | { t: "pic"; block: PaperBlock; w: number; h: number; alt: string }
  | { t: "break" }; // 표지 끝. 다음 쪽이 1쪽

const MM = 72 / 25.4;
export const A4 = { w: 595.28, h: 841.89, x: 85.04, top: 99.2, bottom: 85.04 };
export const WIDTH = A4.w - 2 * A4.x;
export const CELL = { x: 5, y: 3.5 }; // 표 칸 안쪽 여백

/** size: 그래프나 사진의 원래 크기. 없으면 못 넣는 그림 */
export function flowOf(paper: Paper, cover: Cover, size: (b: PaperBlock) => { w: number; h: number } | undefined): Flow[] {
  const out: Flow[] = [];
  const text = (look: LookId, t: string, section?: number) => out.push({ t: "text", look, text: t, section });
  const info = coverLines(cover);
  if (cover.look === "page") {
    text("cover", paper.title);
    if (cover.sub) text("sub", cover.sub);
    if (info.length) {
      text("cover", "");
      out.push({ t: "table", rows: info.map(([k, v]) => [k, k === "이름" ? names(cover).join("\n") : v]), left: [false, false], shares: [0.3, 0.7], width: 280, side: true });
    }
    out.push({ t: "break" });
  } else if (cover.look === "top") {
    text("title", paper.title);
    if (cover.sub) text("sub", cover.sub);
    const line = info.filter(([k]) => k !== "이름").map(([, v]) => v).join("  |  ");
    if (line) text("info", line);
    if (names(cover).length) text("info", names(cover).join(", "));
  }
  paper.sections.forEach((s, i) => {
    for (const b of s.blocks) {
      if (b.t === "h1" || b.t === "h2") text(b.t, b.text, b.t === "h1" ? i : undefined);
      else if (b.t === "p") text("body", b.text);
      else if (b.t === "li") text(b.mark === "•" ? "dot" : b.mark.startsWith("[") ? "ref" : "step", `${b.mark} ${b.text}`);
      else if (b.t === "table") {
        text("over", captionOf(b));
        out.push({ t: "table", rows: b.rows, left: b.left, shares: columnShares(b.rows), width: WIDTH, side: false });
        text("gap", "");
      } else {
        const z = size(b);
        if (z) {
          const k = Math.min(((b.t === "chart" ? 130 : 110) * MM) / z.w, (95 * MM) / z.h);
          out.push({ t: "pic", block: b, w: z.w * k, h: z.h * k, alt: b.title || (b.t === "chart" ? "그래프" : "사진") });
        }
        text("under", captionOf(b) + (z ? "" : " (사진 없음)"));
      }
    }
  });
  return out;
}

/* ---------- 쪽에 놓기 ---------- */

export type Item =
  | { t: "text"; x: number; y: number; text: string; look: LookId; gap: number; section?: number } // y: 글자 밑선, gap: 빈칸마다 더 벌릴 폭
  | { t: "box"; x: number; y: number; w: number; h: number; fill: boolean }
  | { t: "pic"; x: number; y: number; w: number; h: number; block: PaperBlock; alt: string };
export type Page = { items: Item[]; no: number }; // no: 쪽 번호. 표지는 0

export const faceOf = (l: Look): Face => (!l.gothic ? "batang" : l.bold ? "bold" : "gothic");
export type Measure = (ch: string, look: Look) => number;
export const roughly = (dotum: boolean): Measure => (ch, l) => charWidth(ch, dotum && !l.gothic ? "gothic" : faceOf(l));

/** 낱말 단위로 줄을 나눈다. 한 줄보다 긴 낱말(주소)만 글자 단위로 */
function linesOf(text: string, look: Look, width: number, m: Measure): { text: string; w: number; last: boolean; x: number }[] {
  const wide = (s: string) => [...s].reduce((n, ch) => n + m(ch, look), 0) * look.size;
  const out: { text: string; w: number; last: boolean; x: number }[] = [];
  const [left, first] = [look.left ?? 0, look.first ?? 0];
  for (const para of text.split("\n")) {
    let cur = "";
    let w = 0;
    let x = left + first;
    const push = (last: boolean) => {
      const t = cur.trimEnd();
      out.push({ text: t, w: wide(t), last, x });
      [cur, w, x] = ["", 0, left];
    };
    for (const word of para.match(/\S+\s*|\s+/g) ?? []) {
      const bare = wide(word.trimEnd());
      if (cur.trim() && x + w + bare > width) push(false);
      if (x + bare > width)
        for (const ch of word) {
          const cw = m(ch, look) * look.size;
          if (cur && x + w + cw > width) push(false);
          cur += ch;
          w += cw;
        }
      else {
        cur += word;
        w += wide(word);
      }
    }
    push(true);
  }
  return out;
}

type Row = { h: number; before: number; after: number; keep: boolean; draw: (y: number) => Item[]; head?: Row };

export function pagesOf(flow: Flow[], looks: Record<LookId, Look>, m: Measure): Page[] {
  const pages: Page[] = [{ items: [], no: flow.some((f) => f.t === "break") ? 0 : 1 }];
  const room = A4.h - A4.top - A4.bottom;
  let y = 0;
  let last = 0;

  const textAt = (l: { text: string; w: number; last: boolean; x: number }, id: LookId, x: number, width: number, y0: number, section?: number): Item => {
    const look = looks[id];
    const free = width - l.x - l.w;
    const spaces = l.text.split(" ").length - 1;
    const gap = look.align === "both" && !l.last && spaces && free / spaces < look.size ? free / spaces : 0;
    const dx = look.align === "center" ? free / 2 : look.align === "right" ? free : 0;
    // 줄 높이 가운데에 글자를 놓는다 (글자의 위 0.84, 아래 0.21 어림)
    return { t: "text", x: x + l.x + dx, y: y0 + (look.size * look.line) / 2 + look.size * 0.33, text: l.text, look: id, gap, section };
  };

  const rows: (Row | null)[] = []; // null: 표지 끝
  for (const f of flow) {
    if (f.t === "break") rows.push(null);
    else if (f.t === "pic") {
      const x = A4.x + (WIDTH - f.w) / 2;
      rows.push({ h: f.h, before: looks.fig.before ?? 0, after: 0, keep: true, draw: (y0) => [{ t: "pic", x, y: y0, w: f.w, h: f.h, block: f.block, alt: f.alt }] });
    } else if (f.t === "text") {
      const look = looks[f.look];
      const ls = linesOf(f.text, look, WIDTH, m);
      ls.forEach((l, i) =>
        rows.push({
          h: look.size * look.line, before: i ? 0 : (look.before ?? 0), after: i < ls.length - 1 ? 0 : (look.after ?? 0), keep: !!look.keep || (i < ls.length - 1 && look.level !== undefined),
          draw: (y0) => (l.text ? [textAt(l, f.look, A4.x, WIDTH, y0, i ? undefined : f.section)] : []),
        }),
      );
    } else {
      const x0 = A4.x + (WIDTH - f.width) / 2;
      let head: Row | undefined;
      f.rows.forEach((r, i) => {
        const cells = r.map((cell, c) => {
          const id: LookId = (f.side ? c === 0 : i === 0) ? "head" : f.left[c] ? "cellLeft" : "cell";
          const w = f.shares[c] * f.width;
          return { id, w, x: x0 + f.shares.slice(0, c).reduce((a, b) => a + b, 0) * f.width, lines: linesOf(cell, looks[id], w - 2 * CELL.x, m) };
        });
        const line = looks.cell.size * looks.cell.line;
        const h = Math.max(...cells.map((c) => c.lines.length)) * line + 2 * CELL.y;
        const row: Row = {
          h, before: 0, after: 0, keep: i === 0 && f.rows.length > 1, head,
          draw: (y0) =>
            cells.flatMap((c) => [
              { t: "box", x: c.x, y: y0, w: c.w, h, fill: c.id === "head" } as Item,
              ...c.lines.map((l, k) => textAt(l, c.id, c.x + CELL.x, c.w - 2 * CELL.x, y0 + (h - c.lines.length * line) / 2 + k * line)),
            ]),
        };
        if (i === 0 && !f.side) head = row;
        rows.push(row);
      });
    }
  }

  const next = () => {
    pages.push({ items: [], no: pages[pages.length - 1].no + 1 });
    [y, last] = [0, 0];
  };
  rows.forEach((r, i) => {
    if (!r) return next();
    let need = 0;
    for (let k = i; rows[k]; k++) {
      need += (k > i || y ? rows[k]!.before : 0) + rows[k]!.h;
      if (!rows[k]!.keep) break;
      need += rows[k]!.after;
    }
    if (y && y + last + need > room + 0.5) {
      next();
      if (r.head) {
        pages[pages.length - 1].items.push(...r.head.draw(A4.top));
        y = r.head.h;
      }
    }
    y += y ? last + r.before : r.before > 100 ? r.before : 0; // 쪽 맨 위에서는 위 간격을 두지 않는다 (표지만 빼고)
    pages[pages.length - 1].items.push(...r.draw(A4.top + y));
    y += r.h;
    last = r.after;
  });
  return pages.filter((p, i) => i === 0 || p.items.length);
}
