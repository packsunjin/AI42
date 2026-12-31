/*
 * 글 속의 표, 그래프, 사진. 문서는 글자로만 되어 있어서 글자로 적어 두고, 완성본에서 표와 그림으로 바꾼다.
 *
 *   [표] 소금물 농도에 따른 발아율         제목 줄. 없어도 된다
 *   농도(%)⇥싹 튼 씨앗(개)⇥발아율(%)      한 줄이 한 행, 칸은 탭. 엑셀이나 한글 표를 붙이면 그대로 이 모양이다
 *   0⇥10⇥100
 *   [그래프: 꺾은선, 발아율(%)] 제목        바로 위 표로 그린다. 칸 이름을 안 적으면 숫자 칸을 그린다
 *   [사진: 전극을 꽂은 모습.jpg] 설명       자료실에 있는 파일 이름
 *
 * 챗GPT가 쓰는 | 칸 | 칸 | 모양의 표도 읽는다.
 */

export const CHARTS = ["막대", "꺾은선", "띠", "원"] as const;
export type ChartKind = (typeof CHARTS)[number];
export type Chart = { kind: ChartKind; cols: string[]; title: string };
export type Table = { t: "table"; from: number; to: number; title: string; rows: string[][]; charts: Chart[] };
export type Photo = { t: "photo"; from: number; to: number; name: string; title: string };
export type Block = Table | Photo; // from, to: 몇째 줄부터 몇째 줄까지 (0부터, to 포함)

const TITLE = /^\s*(?:\[표\s*\d*\]|<\s*표\s*[\d-]+\s*>|<\s*표\s*[\d-]+\s*[.:]?\s*(?=[^>]+>\s*$)|표\s*\d+\s*[.:)])\s*(.*?)>?\s*$/;
const CHART = /^\s*\[그래프(?::\s*([^\]]*))?\]\s*(.*)$/;
const PHOTO = /^\s*\[사진:\s*([^\]]+?)\s*\]\s*(.*)$/;
const RULE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;

/** 표, 그래프, 사진을 나타내는 줄 */
export const isMarker = (line: string) => /^\s*\[(표\s*\d*|그래프(:[^\]]*)?|사진:[^\]]+)\]/.test(line);
/** 낱말을 셀 때: "[사진: 전극.jpg] 셋째 날" → "셋째 날" */
export const withoutMarkers = (text: string) => text.replace(/^\s*\[(표\s*\d*|그래프(:[^\]\n]*)?|사진:[^\]\n]+)\]/gm, "");

/** 한 줄 → 칸들. 표가 아니면 null */
function cells(line: string): string[] | null {
  if (line.includes("\t")) {
    const c = line.split("\t").map((s) => s.trim());
    return c.length === 2 && /^([•·○●▪*-]|\(?\d{1,2}[.)]|[①-⑳]|[가-하][.)])$/.test(c[0]) ? null : c; // 글머리표나 번호 뒤의 탭
  }
  const t = line.trim();
  return /^\|.*\|$/.test(t) && t.length > 2 ? t.slice(1, -1).split("|").map((s) => s.trim().replace(/^\*\*(.*)\*\*$/, "$1")) : null;
}

/** 행마다 칸 수를 맞추고, 통째로 빈 끝 칸은 버린다 */
export function square(rows: string[][]): string[][] {
  let w = Math.max(...rows.map((r) => r.length));
  while (w > 1 && rows.every((r) => !r[w - 1])) w--;
  return rows.map((r) => Array.from({ length: w }, (_, i) => r[i] ?? ""));
}

function chartOf(m: RegExpMatchArray, rows: string[][]): Chart {
  const [kind = "", ...rest] = (m[1] ?? "").split(",").map((s) => s.trim());
  const said = rest.join(", ");
  const names = plot(rows)[0].slice(1);
  const exact = names.filter((n) => rest.includes(n));
  return {
    kind: CHARTS.find((k) => kind.startsWith(k)) ?? "막대",
    cols: exact.length ? exact : said ? names.filter((n) => n && said.includes(n)) : [],
    title: m[2].trim(),
  };
}

export function blocksOf(text: string): Block[] {
  const lines = text.split("\n");
  const out: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const photo = lines[i].match(PHOTO);
    if (photo) {
      out.push({ t: "photo", from: i, to: i, name: photo[1], title: photo[2].trim() });
      continue;
    }
    const title = lines[i].match(TITLE);
    const rows: string[][] = [];
    let j = title ? i + 1 : i;
    for (; j < lines.length; j++) {
      if (rows.length && RULE.test(lines[j])) continue;
      const c = cells(lines[j]);
      if (!c) break;
      rows.push(c);
    }
    if (rows.length < (/^\s*\[표/.test(lines[i]) ? 1 : 2)) continue;
    const table: Table = { t: "table", from: i, to: j - 1, title: title?.[1].trim() ?? "", rows: square(rows), charts: [] };
    for (;;) {
      const k = lines[j]?.trim() === "" ? j + 1 : j; // 한 줄 띄어도 이 표의 그래프다
      const m = lines[k]?.match(CHART);
      if (!m) break;
      table.charts.push(chartOf(m, table.rows));
      table.to = k;
      j = k + 1;
    }
    out.push(table);
    i = table.to;
  }
  return out;
}

/** 표와 사진이 차지한 줄 번호들 */
export function blockLines(text: string): Set<number> {
  const out = new Set<number>();
  for (const b of blocksOf(text)) for (let i = b.from; i <= b.to; i++) out.add(i);
  return out;
}

const word = (s: string) => s.replace(/[\t\n\r]+/g, " ").replace(/\]/g, ")").replace(/\[/g, "(").trim();

export function tableText(t: Pick<Table, "title" | "rows" | "charts">): string {
  const rows = square(t.rows).filter((r, i) => !i || r.some(Boolean));
  return [
    `[표] ${word(t.title)}`.trim(),
    ...rows.map((r) => r.map((c) => c.replace(/[\t\n\r]+/g, " ").trim()).join("\t")),
    ...t.charts.map((c) => `[그래프: ${[c.kind, ...c.cols.map(word)].join(", ")}] ${word(c.title)}`.trim()),
  ].join("\n");
}

export const photoText = (name: string, title: string) => `[사진: ${name}] ${word(title)}`.trim();

/** 자료실에 올릴 사진 이름: 설명을 이름으로 쓴다. 글에서 어느 사진인지 읽힌다 */
/** 문서에 넣은 사진 주소 */
export const photoUrl = (docId: number, name: string) => `/api/docs/${docId}/photo?name=${encodeURIComponent(name)}`;

export const photoName = (title: string, ext: string) => (title.replace(/[\\/:*?"<>|[\]\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "사진") + "." + ext;

/* ---------- 숫자 읽기 ---------- */

/** "12.5℃", "1,200", "약 30%", "3.2±0.1" → 숫자. 숫자 하나로 읽을 수 없으면 null */
export function num(cell: string): number | null {
  const m = cell.trim().match(/^(?:약\s*)?([-+−]?\d[\d,]*(?:\.\d+)?)\s*(?:±\s*[\d.]+)?\s*(?:[^\d\s.,:/~-][^\d]*)?$/);
  return m ? Number(m[1].replace(/,/g, "").replace("−", "-")) : null;
}

/** 칸 이름의 괄호 안이 단위다: "발아율(%)" → "%". 없으면 값에 붙은 단위 */
export function unitOf(rows: string[][], col: number): string {
  const head = rows[0][col].match(/[([]\s*([^()[\]]+?)\s*[)\]]\s*$/)?.[1];
  if (head) return head;
  const tails = rows.slice(1).map((r) => r[col].match(/\d\s*([^\d\s.,]{1,6})\s*$/)?.[1] ?? "").filter(Boolean);
  return tails.length > (rows.length - 1) / 2 && new Set(tails).size === 1 ? tails[0] : "";
}

/** 그래프로 그릴 모양의 표. 이름이 왼쪽 칸에 있는 표(농도 | 0 | 1 | 2)는 돌려 세운다 */
export function plot(rows: string[][]): string[][] {
  const [head] = rows;
  const flat = head.length > rows.length && head.length > 2 && rows.length > 1 && head.slice(1).every((c) => num(c) !== null || /^\d/.test(c)) && rows.slice(1).every((r) => r.slice(1).some((c) => num(c) !== null));
  return flat ? head.map((_, i) => rows.map((r) => r[i])) : rows;
}

/** 숫자가 든 칸 번호들 (첫 칸은 이름이라 뺀다) */
export function numberCols(rows: string[][]): number[] {
  const body = rows.slice(1);
  return rows[0].map((_, i) => i).slice(1).filter((i) => {
    const filled = body.filter((r) => r[i]);
    return filled.length > 0 && filled.filter((r) => num(r[i]) !== null).length > filled.length / 2;
  });
}

export type Series = { name: string; values: (number | null)[] };
export type ChartData = { x: string; labels: string[]; series: Series[]; unit: string };

/** 표와 그래프 줄 → 그릴 숫자들. 단위가 다른 것은 한 그래프에 같이 그리지 않는다 */
export function chartData(table: Pick<Table, "rows">, chart: Pick<Chart, "cols">): ChartData | null {
  const rows = plot(table.rows);
  const nums = numberCols(rows);
  if (rows.length < 2 || !nums.length) return null;
  const last = nums[nums.length - 1];
  const picked = chart.cols.map((c) => rows[0].indexOf(c)).filter((i) => nums.includes(i));
  const cols = picked.length ? picked : /평균/.test(rows[0][last]) ? [last] : nums.filter((i) => unitOf(rows, i) === unitOf(rows, last));
  const body = rows.slice(1).filter((r) => r[0] || cols.some((i) => r[i]));
  const units = [...new Set(cols.map((i) => unitOf(rows, i)))];
  return {
    x: rows[0][0],
    labels: body.map((r) => r[0]),
    series: cols.map((i) => ({ name: rows[0][i], values: body.map((r) => num(r[i])) })),
    unit: units.length === 1 ? units[0] : "",
  };
}

/** 순서가 있는 이름: 0, 1, 2 / 1일차, 2일차 / 3월, 4월 */
const ordered = (labels: string[]) => {
  const n = labels.map((l) => Number(l.match(/-?\d+(\.\d+)?/)?.[0] ?? NaN));
  return labels.length >= 3 && n.every((v, i) => !Number.isNaN(v) && (!i || v > n[i - 1]));
};

/** 이 표에 어울리는 그래프 */
export function suggest(rows: string[][]): ChartKind {
  const d = chartData({ rows }, { cols: [] });
  if (!d) return "막대";
  const only = d.series.length === 1 ? d.series[0].values : [];
  const sum = only.reduce<number>((a, b) => a + (b ?? 0), 0);
  if (d.unit === "%" && only.length > 1 && only.length <= 6 && Math.abs(sum - 100) < 1.5) return "띠";
  return ordered(d.labels) ? "꺾은선" : "막대";
}

/* ---------- 계산과 문장 ---------- */

const places = (cells: string[]) => Math.max(0, ...cells.map((c) => c.match(/\.(\d+)/)?.[1].length ?? 0));
export const round = (n: number, d: number) => String(Number(n.toFixed(d)));

/** 되풀이해서 잰 칸들(1회, 2회, 3회)의 평균을 끝에 붙인다. 그런 칸이 없으면 숫자 칸 모두의 평균 */
export function addMean(rows: string[][]): string[][] {
  const nums = numberCols(rows).filter((i) => !/평균/.test(rows[0][i]));
  const again = nums.filter((i) => /\d+\s*(회|차|번)|(첫|두|세|네|다섯)\s?번째/.test(rows[0][i]));
  const cols = again.length > 1 ? again : nums;
  if (cols.length < 2) return rows;
  const unit = [...new Set(cols.map((i) => unitOf(rows, i)))];
  const keep = rows.map((r) => r.filter((_, i) => !/^평균/.test(rows[0][i])));
  return keep.map((r, k) => {
    if (!k) return [...r, `평균${unit.length === 1 && unit[0] ? `(${unit[0]})` : ""}`];
    const v = cols.map((i) => num(rows[k][i])).filter((n): n is number => n !== null);
    return [...r, v.length ? round(v.reduce((a, b) => a + b, 0) / v.length, Math.min(2, places(cols.map((i) => rows[k][i])) + 1)) : ""];
  });
}
