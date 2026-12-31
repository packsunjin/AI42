import type { ChartData, ChartKind } from "./blocks";

/*
 * 그래프 하나를 캔버스에 그린다. 화면, 한글·워드·PPT에 넣는 그림, 발표 화면이 모두 이 함수를 쓴다.
 * 축은 하나만 쓰고, 막대는 0에서 시작하고, 값은 막대 끝과 선의 양 끝에만 적는다 (정확한 값은 표에 있다).
 */

export type ChartTheme = { ink: string; ink2: string; grid: string; base: string; surface: string; colors: string[]; font: string; clear?: boolean }; // clear: 바탕을 칠하지 않는다

const FONT = "'Pretendard Variable', Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
// 색약이어도 옆 색과 갈라지게 고른 차례. 흰 종이용과 어두운 화면용
export const LIGHT: ChartTheme = { ink: "#191919", ink2: "#595962", grid: "#e7e7ea", base: "#b9b9c2", surface: "#ffffff", font: FONT, colors: ["#3f63dc", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"] };
export const DARK: ChartTheme = { ink: "#f3f4ff", ink2: "#aeb4d6", grid: "#262a4c", base: "#4b5180", surface: "#0b0d24", font: FONT, colors: ["#6c8cff", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23"] };

export const fmt = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: 2 });

function ticks(min: number, max: number, whole: boolean) {
  const raw = (max - min || 1) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw - 1e-9 && (!whole || Number.isInteger(s))) ?? 1;
  const out: number[] = [];
  for (let i = Math.floor(min / step + 1e-9); i <= Math.ceil(max / step - 1e-9); i++) out.push(Number((i * step).toPrecision(12)));
  return out;
}

/** 색칠한 칸 위의 글자색 */
function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#16161c" : "#ffffff";
}

/** zoom: 그래프 크기는 그대로 두고 글자와 점만 키운다 (발표 화면) */
export function drawChart(c: CanvasRenderingContext2D, d: ChartData, kind: ChartKind, w: number, h: number, th: ChartTheme = LIGHT, zoom = 1) {
  const u = (kind === "띠" ? w / 560 : Math.min(w / 560, h / 300)) * zoom;
  const font = (size: number, weight = 500) => `${weight} ${size * u}px ${th.font}`;
  const text = (s: string, x: number, y: number, o: { size?: number; weight?: number; color?: string; align?: CanvasTextAlign; mid?: boolean } = {}) => {
    c.font = font(o.size ?? 13, o.weight);
    c.fillStyle = o.color ?? th.ink2;
    c.textAlign = o.align ?? "left";
    c.textBaseline = o.mid ? "middle" : "alphabetic";
    c.fillText(s, x, y);
  };
  const wide = (s: string, size = 13, weight = 500) => {
    c.font = font(size, weight);
    return c.measureText(s).width;
  };
  /** 두 줄까지 나누고, 그래도 길면 … */
  const fold = (s: string, max: number, size = 13): string[] => {
    const out = [""];
    for (const part of s.split(/(?<=[\s/·,(])|(?=\()/)) {
      if (wide((out[out.length - 1] + part).trim(), size) <= max || !out[out.length - 1]) out[out.length - 1] += part;
      else out.push(part);
    }
    const two = out.length > 2 ? [out[0], out.slice(1).join("")] : out;
    return two.map((l) => {
      let t = l.trim();
      if (wide(t, size) <= max) return t;
      while (t.length > 1 && wide(t + "…", size) > max) t = t.slice(0, -1);
      return t + "…";
    });
  };
  /** 끝만 둥근 막대. (x, y)에서 dx, dy만큼 */
  const bar = (x: number, y: number, dx: number, dy: number, color: string, end: "up" | "down" | "right" | "left") => {
    const r = Math.min(4 * u, Math.abs(end === "up" || end === "down" ? dy : dx), Math.abs(dx), Math.abs(dy));
    c.beginPath();
    c.roundRect(x, y, dx, dy, end === "up" ? [r, r, 0, 0] : end === "down" ? [0, 0, r, r] : end === "right" ? [0, r, r, 0] : [r, 0, 0, r]);
    c.fillStyle = color;
    c.fill();
  };
  const legend = (names: string[], x: number, y: number, max: number) => {
    let at = x;
    let row = y;
    names.forEach((n, i) => {
      const len = 16 * u + wide(n);
      if (at + len > x + max && at > x) {
        at = x;
        row += 20 * u;
      }
      c.beginPath();
      c.roundRect(at, row - 9.5 * u, 10 * u, 10 * u, 2.5 * u);
      c.fillStyle = th.colors[i % th.colors.length];
      c.fill();
      text(n, at + 15 * u, row);
      at += len + 14 * u;
    });
    return row;
  };

  if (!th.clear) {
    c.fillStyle = th.surface;
    c.fillRect(0, 0, w, h);
  }
  const pad = 14 * u;
  if (kind === "띠" || kind === "원") return parts();

  const all = d.series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  // 선 그래프는 값이 조금씩만 다르면 그 언저리만 보여 준다. 막대는 늘 0에서 시작한다
  if (kind === "막대" || lo > 0 ? lo < (hi - lo) * 3 || kind === "막대" : false) lo = Math.min(0, lo);
  if (hi < 0) hi = 0;
  const ys = ticks(lo, hi, all.every(Number.isInteger));
  lo = ys[0];
  hi = ys[ys.length - 1];

  // 이름이 길면 눕힌 막대로
  const many = d.series.length;
  const n = d.labels.length;
  const flat = kind === "막대" && n <= 12 && d.labels.some((l) => fold(l, (w * 0.86) / n - 6 * u).some((x) => x.endsWith("…")));

  // 머리: 하나면 무엇을 쟀는지, 여럿이면 범례
  let top = pad + 13 * u;
  if (many > 1) top = legend(d.series.map((s) => s.name), pad, top, w - pad * 2);
  else text(d.series[0].name, pad, top);
  top += (flat ? 14 : 27) * u; // 맨 위 값이 제목에 닿지 않게

  if (flat) {
    const left = pad + Math.min(w * 0.36, Math.max(...d.labels.map((l) => Math.max(...fold(l, w * 0.36).map((x) => wide(x)))))) + 10 * u;
    const right = w - pad - Math.max(...all.map((v) => wide(fmt(v), 13, 600))) - 6 * u;
    const bottom = h - pad;
    const X = (v: number) => left + ((v - lo) / (hi - lo)) * (right - left);
    const slot = (bottom - top) / n;
    const thick = Math.min(24 * u, (slot * 0.72 - 2 * u * (many - 1)) / many);
    c.fillStyle = th.base;
    c.fillRect(X(0) - 0.5 * u, top, u, bottom - top);
    d.labels.forEach((l, i) => {
      const mid = top + slot * (i + 0.5);
      const lines = fold(l, w * 0.36);
      lines.forEach((x, k) => text(x, left - 10 * u, mid + (k - (lines.length - 1) / 2) * 15 * u, { align: "right", mid: true, color: th.ink }));
      d.series.forEach((s, k) => {
        const v = s.values[i];
        if (v === null) return;
        const y = mid - (thick * many + 2 * u * (many - 1)) / 2 + k * (thick + 2 * u);
        bar(Math.min(X(0), X(v)), y, Math.abs(X(v) - X(0)), thick, th.colors[k % th.colors.length], v < 0 ? "left" : "right");
        if (thick >= 11 * u) text(fmt(v), X(Math.max(v, 0)) + 6 * u, y + thick / 2, { mid: true, weight: 600, color: th.ink });
      });
    });
    return;
  }

  const left = pad + Math.max(...ys.map((t) => wide(fmt(t), 12))) + 10 * u;
  const right = w - pad - (kind === "꺾은선" ? 14 * u : 0);
  const slot = (right - left) / n;
  // 0, 5, 10, 30처럼 사이가 고르지 않은 숫자는 그 간격대로 놓는다
  const at = d.labels.map((l) => (/^\D*-?\d+(\.\d+)?\D*$/.test(l) ? Number(l.match(/-?\d+(\.\d+)?/)![0]) : NaN));
  const scaled = kind === "꺾은선" && n > 1 && at.every((v, i) => !Number.isNaN(v) && (!i || v > at[i - 1]));
  const inset = Math.min(slot / 2, 26 * u);
  const X = (i: number) => (scaled ? left + inset + ((at[i] - at[0]) / (at[n - 1] - at[0])) * (right - left - inset * 2) : left + slot * (i + 0.5));
  const room = scaled ? Math.min(slot, ...at.slice(1).map((_, i) => X(i + 1) - X(i))) : slot;
  const names = d.labels.map((l) => fold(l, Math.max(slot - 6 * u, 20 * u)));
  const rows = Math.max(...names.map((x) => x.length));
  const bottom = h - pad - (d.x ? 20 * u : 0) - rows * 15 * u - 6 * u;
  const Y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);

  for (const t of ys) {
    c.fillStyle = t === 0 || (t === lo && lo > 0) ? th.base : th.grid;
    c.fillRect(left, Y(t) - 0.5 * u, right - left, u);
    text(fmt(t), left - 8 * u, Y(t), { size: 12, align: "right", mid: true });
  }
  let last = -Infinity;
  names.forEach((lines, i) => {
    const half = Math.max(...lines.map((x) => wide(x))) / 2;
    if (X(i) - half < last + 4 * u) return; // 겹치는 이름은 건너뛴다
    last = X(i) + half;
    lines.forEach((x, k) => text(x, X(i), bottom + (17 + k * 15) * u, { align: "center", color: th.ink }));
  });
  if (d.x) text(d.x, (left + right) / 2, h - pad, { align: "center", size: 12.5 });

  if (kind === "막대") {
    const thick = Math.min(24 * u, (slot * 0.72 - 2 * u * (many - 1)) / many);
    d.series.forEach((s, k) =>
      s.values.forEach((v, i) => {
        if (v === null) return;
        const x = X(i) - (thick * many + 2 * u * (many - 1)) / 2 + k * (thick + 2 * u);
        bar(x, Math.min(Y(0), Y(v)), thick, Math.abs(Y(v) - Y(0)), th.colors[k % th.colors.length], v < 0 ? "down" : "up");
        const label = fmt(v);
        if (wide(label, 12.5, 600) <= (many > 1 ? thick + 4 * u : slot - 4 * u)) text(label, x + thick / 2, v < 0 ? Y(v) + 15 * u : Y(v) - 6 * u, { align: "center", size: 12.5, weight: 600, color: th.ink });
      }),
    );
    return;
  }

  d.series.forEach((s, k) => {
    const color = th.colors[k % th.colors.length];
    c.strokeStyle = color;
    c.lineWidth = 2.2 * u;
    c.lineJoin = c.lineCap = "round";
    c.beginPath();
    let pen = false;
    s.values.forEach((v, i) => {
      if (v === null) pen = false;
      else {
        if (pen) c.lineTo(X(i), Y(v));
        else c.moveTo(X(i), Y(v));
        pen = true;
      }
    });
    c.stroke();
    if (n <= 24)
      s.values.forEach((v, i) => {
        if (v === null) return;
        for (const [r, fill] of [[6, th.surface], [4, color]] as const) {
          c.beginPath();
          c.arc(X(i), Y(v), r * u, 0, 7);
          c.fillStyle = fill;
          c.fill();
        }
      });
  });
  // 값은 양 끝과 가장 큰 곳, 작은 곳에만. 선이 여럿이면 끝에만
  const put: { x: number; y: number }[] = [];
  d.series.forEach((s) => {
    const seen = s.values.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v !== null);
    if (!seen.length) return;
    const by = [...seen].sort((a, b) => b.v - a.v);
    for (const p of many > 1 ? [seen[seen.length - 1]] : new Set([seen[0], seen[seen.length - 1], by[0], by[by.length - 1]])) {
      const near = [s.values[p.i - 1], s.values[p.i + 1]].filter((v): v is number => v != null);
      const under = near.length > 0 && near.every((v) => v >= p.v) && near.some((v) => v > p.v) && Y(p.v) + 20 * u < bottom;
      const spot = { x: X(p.i), y: Y(p.v) + (under ? 20 : -11) * u };
      if (put.some((q) => Math.abs(q.x - spot.x) < 30 * u && Math.abs(q.y - spot.y) < 14 * u) || (room < 24 * u && put.length > 3)) continue;
      put.push(spot);
      text(fmt(p.v), spot.x, spot.y, { align: "center", size: 12.5, weight: 600, color: th.ink });
    }
  });

  /** 전체에서 차지하는 몫: 띠그래프는 묶음마다 한 줄, 원그래프는 첫 묶음만 */
  function parts() {
    // 여섯을 넘으면 작은 것부터 '기타'로 모은다
    const sum = (i: number) => d.series.reduce((a, s) => a + Math.max(0, s.values[i] ?? 0), 0);
    const order = d.labels.map((_, i) => i);
    const keep = new Set(order.length > 6 ? [...order].sort((a, b) => sum(b) - sum(a)).slice(0, 5) : order);
    const labels = [...order.filter((i) => keep.has(i)).map((i) => d.labels[i]), ...(keep.size < order.length ? ["기타"] : [])];
    const shares = d.series.map((s) => {
      const v = order.filter((i) => keep.has(i)).map((i) => Math.max(0, s.values[i] ?? 0));
      if (keep.size < order.length) v.push(order.filter((i) => !keep.has(i)).reduce((a, i) => a + Math.max(0, s.values[i] ?? 0), 0));
      const total = v.reduce((a, b) => a + b, 0) || 1;
      return v.map((x) => x / total);
    });
    const pct = (x: number) => `${fmt(Math.round(x * 1000) / 10)}%`;
    if (kind === "원") {
      const r = Math.min(h / 2 - pad, w * 0.24);
      const [cx, cy] = [w * 0.32, h / 2];
      let a = -Math.PI / 2;
      shares[0].forEach((x, i) => {
        const b = a + x * Math.PI * 2;
        if (x > 0) {
          c.beginPath();
          c.moveTo(cx, cy);
          c.arc(cx, cy, r, a, b);
          c.closePath();
          c.fillStyle = th.colors[i % th.colors.length];
          c.fill();
          c.strokeStyle = th.surface;
          c.lineWidth = 2 * u;
          c.stroke();
          if (x >= 0.08) text(pct(x), cx + Math.cos((a + b) / 2) * r * 0.64, cy + Math.sin((a + b) / 2) * r * 0.64, { align: "center", mid: true, weight: 700, color: inkOn(th.colors[i % th.colors.length]) });
        }
        a = b;
      });
      labels.forEach((l, i) => {
        const y = cy + (i - (labels.length - 1) / 2) * 26 * u;
        c.beginPath();
        c.roundRect(w * 0.6, y - 5.5 * u, 11 * u, 11 * u, 2.5 * u);
        c.fillStyle = th.colors[i % th.colors.length];
        c.fill();
        const v = pct(shares[0][i]);
        text(fold(l, w * 0.4 - 24 * u - pad - wide(v, 14, 700))[0], w * 0.6 + 18 * u, y, { mid: true, size: 14, color: th.ink });
        text(v, w - pad, y, { mid: true, size: 14, weight: 700, color: th.ink, align: "right" });
      });
      return;
    }
    const y0 = legend(labels, pad, pad + 13 * u, w - pad * 2) + 18 * u;
    const left = d.series.length > 1 ? pad + Math.min(w * 0.28, Math.max(...d.series.map((s) => wide(s.name)))) + 10 * u : pad;
    const slot = (h - pad - 22 * u - y0) / d.series.length;
    const thick = Math.min(slot * 0.72, 56 * u);
    shares.forEach((v, k) => {
      const mid = y0 + slot * (k + 0.5);
      if (d.series.length > 1) fold(d.series[k].name, w * 0.28).slice(0, 2).forEach((x, i, l) => text(x, left - 10 * u, mid + (i - (l.length - 1) / 2) * 15 * u, { align: "right", mid: true, color: th.ink }));
      let x = left;
      const full = w - pad - left;
      v.forEach((s, i) => {
        const len = s * full;
        if (len > 2 * u) {
          c.fillStyle = th.colors[i % th.colors.length];
          c.fillRect(x, mid - thick / 2, len - (i < v.length - 1 ? 2 * u : 0), thick);
          if (wide(pct(s), 14, 700) < len - 8 * u) text(pct(s), x + len / 2, mid, { align: "center", mid: true, size: 14, weight: 700, color: inkOn(th.colors[i % th.colors.length]) });
        }
        x += len;
      });
    });
    for (const t of [0, 25, 50, 75, 100]) text(`${t}%`, left + ((w - pad - left) * t) / 100, h - pad, { size: 12, align: t === 0 ? "left" : t === 100 ? "right" : "center" });
  }
}

/** 그림 파일로. 한글·워드·PPT에 넣는다 */
export async function chartPng(d: ChartData, kind: ChartKind, w = 560, h = chartHeight(d, kind), th: ChartTheme = LIGHT, scale = 3, zoom = 1): Promise<Blob> {
  await document.fonts?.load(`600 16px 'Pretendard Variable'`, "가1").catch(() => []);
  const el = document.createElement("canvas");
  el.width = w * scale;
  el.height = h * scale;
  const c = el.getContext("2d")!;
  c.scale(scale, scale);
  drawChart(c, d, kind, w, h, th, zoom);
  return new Promise((ok, no) => el.toBlob((b) => (b ? ok(b) : no(new Error("그래프를 그리지 못했어요."))), "image/png"));
}

export const chartHeight = (d: ChartData, kind: ChartKind) => (kind === "띠" ? 96 + 64 * d.series.length : 300);
