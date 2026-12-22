"use client";

import { useEffect, useRef } from "react";
import type { ChartData, ChartKind } from "@/lib/blocks";
import { chartHeight, drawChart, LIGHT, type ChartTheme } from "@/lib/chartDraw";

/** 그래프. 폭에 맞춰 다시 그린다 */
export default function ChartCanvas({ data, kind, alt, theme = LIGHT }: { data: ChartData; kind: ChartKind; alt: string; theme?: ChartTheme }) {
  const el = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = el.current!;
    const draw = () => {
      const w = c.clientWidth;
      if (!w) return;
      const h = (chartHeight(data, kind) * w) / 560;
      const k = Math.max(2, window.devicePixelRatio || 1);
      c.width = Math.round(w * k);
      c.height = Math.round(h * k);
      const ctx = c.getContext("2d")!;
      ctx.scale(k, k);
      drawChart(ctx, data, kind, w, h, theme);
    };
    draw();
    void document.fonts?.load("600 16px 'Pretendard Variable'", "가1").then(draw);
    const ro = new ResizeObserver(draw);
    ro.observe(c.parentElement!);
    return () => ro.disconnect();
  }, [data, kind, theme]);
  return <canvas ref={el} role="img" aria-label={alt} style={{ display: "block", width: "100%", aspectRatio: `560 / ${chartHeight(data, kind)}` }} />;
}
