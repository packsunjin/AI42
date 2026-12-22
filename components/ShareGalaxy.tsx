"use client";

import { useEffect, useRef, useState } from "react";
import Galaxy from "./Galaxy";
import ZoomButtons from "./ZoomButtons";
import Cosmos, { newView } from "./Cosmos";
import type { Graph } from "@/lib/keywords";

export default function ShareGalaxy({ graph }: { graph: Graph }) {
  const [flat, setFlat] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const view = useRef(newView());
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1200, h: 640 });
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      const h = Math.round(e.contentRect.height);
      if (w > 50 && h > 50) setSize((s) => (Math.abs(s.w - w) > 8 || Math.abs(s.h - h) > 8 ? { w, h } : s));
    });
    ro.observe(stage.current!);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={stage} className="space-map share-space">
      <Cosmos view={view} stage={stage} />
      <Galaxy bare view={view} aim={pick} text="" graph={graph} width={size.w} height={size.h} selected={pick} onSelect={setPick} flat={flat} onFlatChange={setFlat} />
      <ZoomButtons view={view} />
    </div>
  );
}
