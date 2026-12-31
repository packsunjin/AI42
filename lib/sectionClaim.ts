// 같이 쓰기: 글을 칸(소제목 하나와 그 아래 글)으로 나눈다. 브라우저와 서버가 같이 쓴다.
import { headingLines } from "./docView";

/**
 * key: 칸 이름 (같은 이름이 또 나오면 "이름 (2)"). at: 소제목 줄이 시작하는 자리.
 * from, to: 칸 글 (소제목 다음 줄부터 다음 소제목 앞 줄바꿈까지). open: 소제목 아래 줄이 하나도 없음 → 글을 넣을 때 앞에 줄바꿈
 */
export type Cell = { key: string; title: string; line: number; at: number; from: number; to: number; open: boolean };

export function cellsOf(text: string): Cell[] {
  const lines = text.split("\n");
  const heads = [...headingLines(text)].sort((a, b) => a - b);
  const starts: number[] = [];
  let p = 0;
  for (const l of lines) (starts.push(p), (p += l.length + 1));
  const seen = new Map<string, number>();
  return heads.map((k, n) => {
    const title = lines[k].trim().replace(/^#{1,3}\s/, "");
    const c = (seen.get(title) ?? 0) + 1;
    seen.set(title, c);
    const next = heads[n + 1];
    const open = next === k + 1 || k === lines.length - 1;
    const end = starts[k] + lines[k].length;
    const from = open ? end : starts[k + 1];
    const to = open ? end : next !== undefined ? starts[next] - 1 : text.length;
    return { key: c > 1 ? `${title} (${c})` : title, title, line: k, at: starts[k], from, to, open };
  });
}

/** pos 자리가 든 칸. 첫 소제목 앞이면 null */
export function cellAt(cells: Cell[], pos: number): Cell | null {
  let out: Cell | null = null;
  for (const c of cells) if (c.at <= pos) out = c;
  return out;
}

export const bodyOf = (text: string, c: Cell) => text.slice(c.from, c.to);

/** 칸 글을 next 로 바꾸는 편집 [from, to, next] */
export const cellEdit = (c: Cell, next: string): [number, number, string] => (c.open ? [c.from, c.from, next ? "\n" + next : ""] : [c.from, c.to, next]);

/** 같은 글인지 (끝 빈 줄, 끝 공백은 안 본다) */
export const sameBody = (a: string, b: string) => a.trimEnd() === b.trimEnd();
