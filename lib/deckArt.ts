"use client";

import type { Theme } from "./slideLayout";

/*
 * 발표 바탕 그림. 그림 파일을 따로 두지 않고 캔버스에 그린다. 화면과 PPT 파일이 같은 그림을 쓴다.
 */

/** 늘 같은 그림이 나오는 난수 */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** 구름 무늬: 점점 잘게 겹친 얼룩. 0~1 */
function cloud(w: number, h: number, seed: number, stretch = 1) {
  const out = new Float32Array(w * h);
  let amp = 0.5;
  for (let o = 0, n = 3; o < 5; o++, n *= 2, amp /= 2) {
    const r = dice(seed + o * 97);
    const g = Array.from({ length: (n * 2 + 2) * (n + 2) }, r);
    const at = (x: number, y: number) => g[y * (n * 2 + 2) + x];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const [u, v] = [(x / w) * n * 2 / stretch, (y / h) * n];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const s = (t: number) => t * t * (3 - 2 * t);
        const [a, b] = [s(u - i), s(v - j)];
        out[y * w + x] += amp * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
      }
  }
  return out;
}

/** 얼룩을 색으로 바꿔 작은 그림에 그리고 크게 편다. 저절로 부드러워진다 */
function smear(c: CanvasRenderingContext2D, w: number, h: number, paint: (i: number, x: number, y: number) => [number, number, number, number]) {
  const el = document.createElement("canvas");
  [el.width, el.height] = [240, 135];
  const g = el.getContext("2d")!;
  const img = g.createImageData(240, 135);
  for (let i = 0; i < 240 * 135; i++) img.data.set(paint(i, (i % 240) / 240, Math.floor(i / 240) / 135), i * 4);
  g.putImageData(img, 0, 0);
  c.imageSmoothingQuality = "high";
  c.drawImage(el, 0, 0, w, h);
}

export function drawBack(c: CanvasRenderingContext2D, theme: Theme, w: number, h: number) {
  const k = w / 1280;
  c.fillStyle = theme.bg;
  c.fillRect(0, 0, w, h);
  if (theme.id === "sky") {
    const base = c.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, "#080a26");
    base.addColorStop(0.55, "#0f133f");
    base.addColorStop(1, "#1b2266");
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    // 비스듬히 흐르는 은하수
    const [a, b] = [cloud(240, 135, 7), cloud(240, 135, 41)];
    smear(c, w, h, (i, x, y) => {
      const off = y - (0.86 - x * 0.78);
      const band = Math.exp(-(off * off) / 0.05);
      const m = Math.max(0, a[i] - 0.34) * 1.9;
      const violet = Math.min(1, b[i] * 1.3);
      return [70 + 70 * violet, 84 + 36 * (1 - violet), 210, 255 * Math.min(0.5, band * m * 0.95)];
    });
    const r = dice(3);
    for (let i = 0; i < 620; i++) {
      const [x, y] = [r() * w, r() * h];
      const near = Math.exp(-((y / h - (0.86 - (x / w) * 0.78)) ** 2) / 0.04);
      if (r() > 0.45 + near * 0.55) continue; // 은하수 쪽에 별이 더 많다
      const size = (0.35 + r() ** 5 * 1.35) * k;
      c.globalAlpha = 0.25 + r() * 0.6;
      c.fillStyle = ["#ffffff", "#dfe6ff", "#c8d5ff", "#ffe9d6"][Math.floor(r() * 4)];
      c.beginPath();
      c.arc(x, y, size, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  } else if (theme.id === "board") {
    // 지우개로 닦은 칠판
    const [a, b] = [cloud(240, 135, 12, 2.4), cloud(240, 135, 77)];
    smear(c, w, h, (i, x, y) => [225, 240, 232, 255 * Math.max(0, (a[i] * 0.6 + b[i] * 0.4 - 0.36) * 0.16)]);
    const edge = c.createRadialGradient(w / 2, h / 2, h * 0.4, w / 2, h / 2, w * 0.62);
    edge.addColorStop(0, "rgba(0,0,0,0)");
    edge.addColorStop(1, "rgba(0,12,8,0.28)");
    c.fillStyle = edge;
    c.fillRect(0, 0, w, h);
  } else if (theme.id === "grid") {
    for (let i = 0; i * 32 <= 1280; i++) {
      c.fillStyle = i % 5 ? "#e6ecf8" : "#d3ddf2";
      c.fillRect(Math.round(i * 32 * k), 0, k, h);
      if (i * 32 <= 720) c.fillRect(0, Math.round((i * 32 + 8) * k), w, k);
    }
  }
}

/** PPT 에 넣을 바탕 그림 */
export function backFile(theme: Theme): Promise<{ blob: Blob; ext: "jpg" | "png" }> {
  const el = document.createElement("canvas");
  [el.width, el.height] = [1920, 1080];
  drawBack(el.getContext("2d")!, theme, 1920, 1080);
  const ext = theme.id === "grid" ? "png" : "jpg";
  return new Promise((ok, no) => el.toBlob((blob) => (blob ? ok({ blob, ext }) : no(new Error("바탕을 그리지 못했어요."))), ext === "jpg" ? "image/jpeg" : "image/png", 0.86));
}
