"use client";

import { useState } from "react";
import Galaxy from "./Galaxy";
import type { Graph } from "@/lib/keywords";

export default function ShareGalaxy({ graph }: { graph: Graph }) {
  const [flat, setFlat] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  return (
    <div className="space-map" style={{ position: "relative", borderRadius: 14, overflow: "hidden", width: "100%", height: "auto", aspectRatio: "1200 / 640" }}>
      <Galaxy text="" graph={graph} width={1200} height={640} selected={pick} onSelect={setPick} flat={flat} onFlatChange={setFlat} />
    </div>
  );
}
