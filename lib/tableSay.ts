import { chartData, num, plot, round, unitOf, type Chart, type ChartData, type Table } from "./blocks";
import { fillFrame, fitJosa } from "./josa";
import { toSentence, type Tone } from "./tone";

/*
 * 표에 있는 숫자로 문장 만들기. 표에 있는 것만 말하고, 까닭은 짐작하지 않는다.
 * "농도가 0%에서 3%로 높아질수록 발아율은 100%에서 20%로 낮아졌다."
 */

type Way = { up: string; down: string; max: string; min: string; rise: string; fall: string };
const way = (up: string, down: string, max: string, min: string, rise = up.replace(/졌다$/, "질수록"), fall = down.replace(/졌다$/, "질수록")): Way => ({ up, down, max, min, rise, fall });
const COUNT = /수$|개수|인원|횟수|양$|빈도|무게|질량|부피|금액|용돈|판매|득표|표$|명$/;
const WAYS: [RegExp, Way][] = [
  [/속도|빠르기|속력/, way("빨라졌다", "느려졌다", "빨랐", "느렸")],
  [/시간|기간|길이|거리|뿌리|줄기/, way("길어졌다", "짧아졌다", "길었", "짧았")],
  [/율|률|농도|온도|습도|점수|확률|전압|압력|높이|성적|만족도|세기|pH|도$/, way("높아졌다", "낮아졌다", "높았", "낮았")],
  [COUNT, way("늘었다", "줄었다", "많았", "적었", "늘수록", "줄수록")],
];
const BY_UNIT: [RegExp, number][] = [[/^(m\/s|km\/h|초속|시속)/, 0], [/^(초|분|시간|일|주|개월|년|mm|cm|m|km)$/, 1], [/^(%|%p|℃|도|점|V|mV|A|mA|Pa|lx|dB|등급)$/, 2], [/^(명|개|표|건|회|번|원|마리|장|권|g|kg|mg|L|mL|ml)$/, 3]];
/** 이름을 보고, 이름으로 모르면 단위를 보고 고른다: 평균(%) → 높다, 평균(초) → 길다. 키, 크기는 크다 */
const wayOf = (name: string, unit = "") =>
  WAYS.find(([re]) => re.test(name))?.[1] ?? (/키$|크기|넓이|면적|지름|차이$/.test(name) ? undefined : WAYS[BY_UNIT.find(([re]) => re.test(unit))?.[1] ?? -1]?.[1]) ?? way("커졌다", "작아졌다", "컸", "작았");

export const bare = (name: string) => name.replace(/\s*[([][^()[\]]*[)\]]\s*$/, "").trim() || name;
/** 칸에 단위가 없으면 붙인다: 0 → 0% */
const withUnit = (cell: string, unit: string) => (unit && /\d$/.test(cell) ? cell + unit : cell);
const ro = (w: string) => w + fitJosa(w, "으로");

export type Fact = {
  text: string;
  /** 문장에 나온 값: 어느 때 얼마 */
  at: string;
  value: string;
  name: string;
};

export function factsOf(table: Pick<Table, "rows"> & { title?: string }, chart: Pick<Chart, "cols"> = { cols: [] }): Fact[] {
  const d = chartData(table, chart);
  if (!d || d.labels.length < 2) return [];
  const rows = plot(table.rows);
  const xUnit = unitOf(rows, 0);
  const xs = d.labels.map((l) => withUnit(l, xUnit));
  const xn = d.labels.map((l) => (/^\D*-?\d+(\.\d+)?\D*$/.test(l) ? Number(l.match(/-?\d+(\.\d+)?/)![0]) : NaN));
  const ordered = xs.length >= 3 && xn.every((v, i) => !Number.isNaN(v) && (!i || v > xn[i - 1]));
  const when = /\d\s*(일차?|주차?|개월|월|년|시|분|초|회|차시|학년)$/.test(xs[0]) && !/[가-힣]/.test(bare(d.x).replace(/날짜|시간|때|일차|요일|월|주/g, ""));
  const what = table.title?.match(/(?:에 따른|별) (\S+(?: \S+)?)$/)?.[1]; // "농도에 따른 발아율"
  const out: Fact[] = [];
  for (const s of d.series.slice(0, 3)) {
    const col = rows[0].indexOf(s.name);
    const unit = unitOf(rows, col);
    const ys = s.values.map((v, i) => ({ v, i, text: withUnit(rows.slice(1).filter((r) => r[0] || r[col])[i]?.[col] ?? "", unit) })).filter((y): y is { v: number; i: number; text: string } => y.v !== null);
    if (ys.length < 2) continue;
    const name = what && bare(s.name) === "평균" ? `${what} 평균` : bare(s.name);
    const w = wayOf(name, unit);
    const [a, z] = [ys[0], ys[ys.length - 1]];
    const up = ys.every((y, i) => !i || y.v >= ys[i - 1].v);
    const down = ys.every((y, i) => !i || y.v <= ys[i - 1].v);
    if (ordered && up !== down) {
      const end = `${fillFrame("{}은/는", name)} ${a.text}에서 ${ro(z.text)} ${up ? w.up : w.down}.`;
      out.push({ name, at: xs[z.i], value: z.text, text: when ? `${xs[a.i]}부터 ${xs[z.i]}까지 ${end}` : `${fillFrame("{}이/가", bare(d.x))} ${xs[a.i]}에서 ${ro(xs[z.i])} ${wayOf(bare(d.x), xUnit).rise} ${end}` });
    }
    const max = Math.max(...ys.map((y) => y.v));
    const min = Math.min(...ys.map((y) => y.v));
    const [hi, lo] = [ys.filter((y) => y.v === max), ys.filter((y) => y.v === min)];
    if (max > min && hi.length === 1 && lo.length === 1) {
      const at = (i: number) => (Number.isNaN(xn[i]) || !ordered ? fillFrame("{}이/가", xs[i]) : when ? `${xs[i]}에` : `${fillFrame("{}이/가", bare(d.x))} ${xs[i]}일 때`);
      out.push({ name, at: xs[hi[0].i], value: hi[0].text, text: `${fillFrame("{}은/는", name)} ${at(hi[0].i)} ${ro(hi[0].text)} 가장 ${w.max}고, ${at(lo[0].i).replace(/^.*이|^.*가/, (m) => (ordered && !when ? "" : m)).trim()} ${ro(lo[0].text)} 가장 ${w.min}다.` });
      const gap = round(max - min, 2);
      const k = max / min;
      if (min > 0 && k >= 1.5 && !/℃|도|pH|점|등급/.test(unit) && !ordered) out.push({ name, at: xs[hi[0].i], value: hi[0].text, text: `${fillFrame("{}은/는", xs[hi[0].i])} ${xs[lo[0].i]}의 약 ${round(k, 1)}배였다.` });
      else out.push({ name, at: xs[hi[0].i], value: hi[0].text, text: `가장 큰 값과 작은 값은 ${gap}${unit === "%" ? "%포인트" : unit} 차이가 났다.` });
      const total = ys.reduce((n, y) => n + y.v, 0);
      if (!ordered && /^(명|개|표|건|회)$/.test(unit) && ys.every((y) => Number.isInteger(y.v)))
        out.push({ name, at: xs[hi[0].i], value: hi[0].text, text: `${fillFrame("{}은/는", xs[hi[0].i])} 전체 ${total}${unit} 가운데 ${hi[0].text}(${Math.round((max / total) * 100)}%)이었다.` });
    }
  }
  return out;
}

/** 글 말투에 맞춘 문장들 */
export const sayTable = (table: Pick<Table, "rows"> & { title?: string }, chart: Pick<Chart, "cols"> | undefined, tone: Tone) =>
  [...new Set(factsOf(table, chart).map((f) => toSentence(f.text, tone)))];

export const chartAlt = (table: Pick<Table, "rows" | "title">, chart: Chart) => {
  const d = chartData(table, chart);
  return d ? altOf(d, chart.kind, chart.title || table.title) : "";
};
export const altOf = (d: ChartData, kind: string, title: string) =>
  `${kind} 그래프. ${title}. ${d.series.map((s) => `${s.name}: ${d.labels.map((l, i) => `${l} ${s.values[i] ?? "없음"}`).join(", ")}`).join(". ")}`;

export { num };
