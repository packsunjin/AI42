"use client";

import { box } from "./box";
import { later } from "./later";
import type { AnalysisT } from "./galaxyAi";

import { KEY_STORAGE } from "./keyStorage";
export { KEY_STORAGE };

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const cacheKey = (target: string, text: string, career: string) => `ai42-galaxy:${target}:${hash(text + "|" + career)}`;

/** 같은 글이면 전에 받은 분석을 다시 쓴다 (AI 횟수와 돈을 아낀다) */
export function cachedAnalysis(target: string, text: string, career: string): AnalysisT | null {
  try {
    const raw = box().getItem(cacheKey(target, text, career));
    return raw ? (JSON.parse(raw) as AnalysisT) : null;
  } catch {
    return null;
  }
}

/**
 * 키워드 우주 AI 분석.
 * serverAi(모둠 패스)면 서버가 부르고, 아니면 이 브라우저에 저장된 내 Claude 키로 부른다.
 */
export async function analyze(opts: {
  target: { docId?: number; teamId?: number };
  title: string;
  text: string;
  career: string;
  serverAi: boolean;
}): Promise<AnalysisT> {
  const { target, title, text, career, serverAi } = opts;
  const tkey = target.docId ? `d${target.docId}` : `t${target.teamId}`;
  let out: AnalysisT;
  if (serverAi) {
    const r = await fetch("/api/galaxy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(target),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error ?? "AI 분석을 하지 못했어요.");
    out = d as AnalysisT;
  } else {
    const key = box().getItem(KEY_STORAGE);
    if (!key) throw new Error("문서 화면 오른쪽 'AI에게 부탁하기'에 내 Claude API 키를 넣거나, 모둠 패스가 있으면 키 없이 쓸 수 있어요.");
    const { askGalaxy } = await later(import("./myClaude"));
    out = await askGalaxy(key, title, text, career);
  }
  try {
    box().setItem(cacheKey(tkey, text, career), JSON.stringify(out));
  } catch {}
  return out;
}

/** 화면의 우주를 PNG로 내려받는다 (발표 자료, 보고서에 붙이기) */
export async function savePng(svg: SVGSVGElement, name: string, backdrop?: HTMLCanvasElement | null) {
  const vb = svg.viewBox.baseVal;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll(".g-flow, .g-pulse, .g-nova, .g-flash, .g-ripple").forEach((el) => el.remove());
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(vb.width));
  clone.setAttribute("height", String(vb.height));
  // 공유될 때 어디서 만든 그림인지 보이도록 왼쪽 아래에 표시
  const mark = document.createElementNS("http://www.w3.org/2000/svg", "text");
  mark.setAttribute("x", "24");
  mark.setAttribute("y", String(vb.height - 24));
  mark.setAttribute("fill", "#ffffff");
  mark.setAttribute("fill-opacity", "0.7");
  mark.setAttribute("font-size", "16");
  mark.setAttribute("font-weight", "700");
  mark.setAttribute("font-family", "Pretendard Variable, Pretendard, sans-serif");
  mark.textContent = `${name}  |  글자리 키워드 우주`;
  clone.appendChild(mark);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise((ok, fail) => {
      img.onload = ok;
      img.onerror = fail;
      img.src = url;
    });
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = vb.width * scale;
    canvas.height = vb.height * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.fillStyle = "#04040d";
    ctx.fillRect(0, 0, vb.width, vb.height);
    if (backdrop?.width) {
      const b = backdrop.getBoundingClientRect();
      const s = svg.getBoundingClientRect();
      const k = backdrop.width / b.width;
      ctx.drawImage(backdrop, (s.left - b.left) * k, (s.top - b.top) * k, s.width * k, s.height * k, 0, 0, vb.width, vb.height);
    }
    ctx.drawImage(img, 0, 0);
    const png = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
    if (!png) throw new Error("이미지를 만들지 못했어요.");
    const href = URL.createObjectURL(png);
    const a = document.createElement("a");
    a.download = `키워드우주_${name.replace(/[\\/:*?"<>|]/g, "_")}.png`;
    a.href = href;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
  } finally {
    URL.revokeObjectURL(url);
  }
}
