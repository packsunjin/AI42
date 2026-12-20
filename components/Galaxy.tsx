"use client";

import { useMemo, useState } from "react";
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3-force";
import { keywordGraph, type Graph } from "@/lib/keywords";

/**
 * 키워드 우주: 많이 쓴 낱말은 크고 밝은 별, 같은 문장에 함께 나온 낱말은 별자리 선으로 잇는다.
 * 서로 자주 엮인 무리는 같은 색 성운으로 감싼다.
 */
const PALETTE = ["#7aa2ff", "#c084fc", "#f472b6", "#5eead4", "#fbbf24", "#60a5fa", "#fb923c", "#a3e635"];

type Star = { id: number; word: string; n: number; x: number; y: number; r: number; c: number };

function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 가장 세게 이어진 더 큰 별을 따라가서, 같은 꼭대기 별을 가진 별끼리 한 무리 */
function clusters(g: Graph) {
  const best = g.nodes.map(() => ({ to: -1, w: 0 }));
  for (const e of g.edges) {
    for (const [a, b] of [
      [e.a, e.b],
      [e.b, e.a],
    ]) {
      if (g.nodes[b].n >= g.nodes[a].n && b !== a && e.w > best[a].w) best[a] = { to: b, w: e.w };
    }
  }
  const root = (i: number, seen = new Set<number>()): number =>
    best[i].to < 0 || seen.has(i) ? i : (seen.add(i), root(best[i].to, seen));
  const roots = new Map<number, number>();
  return g.nodes.map((_, i) => {
    const r = root(i);
    if (!roots.has(r)) roots.set(r, roots.size);
    return roots.get(r)! % PALETTE.length;
  });
}

function layout(g: Graph, W: number, H: number): Star[] {
  const top = g.nodes[0]?.n ?? 1;
  const color = clusters(g);
  const rand = seeded(7);
  const nodes = g.nodes.map((k, i) => ({
    id: i,
    word: k.word,
    n: k.n,
    r: 2.2 + Math.sqrt(k.n / top) * 7,
    c: color[i],
    x: W / 2 + (rand() - 0.5) * W * 0.6,
    y: H / 2 + (rand() - 0.5) * H * 0.6,
  }));
  const links = g.edges.map((e) => ({ source: e.a, target: e.b, w: e.w }));
  const sim = forceSimulation(nodes)
    .force(
      "link",
      forceLink(links)
        .id((d) => (d as { id: number }).id)
        .distance((l) => 70 / Math.sqrt((l as { w: number }).w))
        .strength(0.6),
    )
    .force("charge", forceManyBody().strength(-160))
    .force("center", forceCenter(W / 2, H / 2))
    .force("x", forceX(W / 2).strength(0.05))
    .force("y", forceY(H / 2).strength(0.08))
    .force("collide", forceCollide<(typeof nodes)[number]>((d) => d.r + 14 + d.word.length * 3))
    .stop();
  for (let i = 0; i < 320; i++) sim.tick();
  const pad = 40;
  return nodes.map((d) => ({ ...d, x: Math.max(pad, Math.min(W - pad, d.x)), y: Math.max(pad, Math.min(H - pad, d.y)) }));
}

export default function Galaxy({
  text,
  width = 800,
  height = 520,
  max = 28,
  selected,
  onSelect,
  compact = false,
}: {
  text: string;
  width?: number;
  height?: number;
  max?: number;
  selected?: string | null;
  onSelect?: (word: string | null) => void;
  compact?: boolean;
}) {
  const graph = useMemo(() => keywordGraph(text, max), [text, max]);
  const sig = graph.nodes.map((k) => k.word + k.n).join(",") + "|" + graph.edges.map((e) => `${e.a}-${e.b}-${e.w}`).join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stars = useMemo(() => layout(graph, width, height), [sig, width, height]);
  const [hover, setHover] = useState<number | null>(null);

  const bg = useMemo(() => {
    const r = seeded(42);
    return Array.from({ length: compact ? 60 : 160 }, () => ({ x: r() * width, y: r() * height, s: r() * 1.1 + 0.2, d: r() * 6 }));
  }, [width, height, compact]);

  const focus = hover ?? stars.find((s) => s.word === selected)?.id ?? null;
  const near = new Set<number>();
  if (focus !== null) {
    near.add(focus);
    for (const e of graph.edges) {
      if (e.a === focus) near.add(e.b);
      if (e.b === focus) near.add(e.a);
    }
  }
  const dim = (i: number) => focus !== null && !near.has(i);

  const groups = new Map<number, Star[]>();
  for (const s of stars) groups.set(s.c, [...(groups.get(s.c) ?? []), s]);
  const maxW = Math.max(1, ...graph.edges.map((e) => e.w));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="galaxy"
      role="img"
      aria-label={`키워드 우주: ${stars
        .slice(0, 8)
        .map((s) => `${s.word} ${s.n}번`)
        .join(", ")}`}
      onMouseLeave={() => setHover(null)}
    >
      <defs>
        <radialGradient id="g-space" cx="50%" cy="45%" r="75%">
          <stop offset="0%" stopColor="#1a1440" />
          <stop offset="55%" stopColor="#0b0b24" />
          <stop offset="100%" stopColor="#04040d" />
        </radialGradient>
        <filter id="g-nebula" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={compact ? 18 : 34} />
        </filter>
        <filter id="g-glow" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="3.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {graph.edges.map((e, i) => {
          const a = stars[e.a];
          const b = stars[e.b];
          return (
            <linearGradient key={i} id={`g-e${i}`} gradientUnits="userSpaceOnUse" x1={a.x} y1={a.y} x2={b.x} y2={b.y}>
              <stop offset="0%" stopColor={PALETTE[a.c]} />
              <stop offset="100%" stopColor={PALETTE[b.c]} />
            </linearGradient>
          );
        })}
      </defs>

      <rect width={width} height={height} fill="url(#g-space)" />

      <g aria-hidden>
        {bg.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.s} fill="#fff" className="g-twinkle" style={{ animationDelay: `${s.d}s` }} />
        ))}
      </g>

      <g aria-hidden filter="url(#g-nebula)" style={{ mixBlendMode: "screen" }}>
        {[...groups].map(([c, list]) => {
          const cx = list.reduce((t, s) => t + s.x, 0) / list.length;
          const cy = list.reduce((t, s) => t + s.y, 0) / list.length;
          const spread = Math.max(40, ...list.map((s) => Math.hypot(s.x - cx, s.y - cy)));
          return (
            <g key={c} opacity={focus !== null && !list.some((s) => near.has(s.id)) ? 0.25 : 1}>
              <ellipse cx={cx} cy={cy} rx={spread * 1.1} ry={spread * 0.8} fill={PALETTE[c]} opacity={0.22} />
              {list.map((s) => (
                <circle key={s.id} cx={s.x} cy={s.y} r={s.r * 5} fill={PALETTE[c]} opacity={0.18} />
              ))}
            </g>
          );
        })}
      </g>

      <g aria-hidden>
        {graph.edges.map((e, i) => {
          const a = stars[e.a];
          const b = stars[e.b];
          const on = focus !== null && (e.a === focus || e.b === focus);
          return (
            <line
              key={i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={`url(#g-e${i})`}
              strokeWidth={0.5 + (e.w / maxW) * 2}
              strokeLinecap="round"
              opacity={focus === null ? 0.25 + (e.w / maxW) * 0.45 : on ? 0.95 : 0.06}
              style={{ transition: "opacity .25s" }}
            />
          );
        })}
      </g>

      <g>
        {stars.map((s, i) => {
          const big = s.r > 6;
          return (
            <g
              key={s.word}
              transform={`translate(${s.x} ${s.y})`}
              opacity={dim(s.id) ? 0.22 : 1}
              style={{ transition: "opacity .25s", cursor: onSelect ? "pointer" : "default" }}
              onMouseEnter={() => setHover(s.id)}
              onClick={() => onSelect?.(selected === s.word ? null : s.word)}
              tabIndex={onSelect ? 0 : undefined}
              role={onSelect ? "button" : undefined}
              aria-label={`${s.word} ${s.n}번`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect?.(selected === s.word ? null : s.word);
                }
              }}
              onFocus={() => setHover(s.id)}
              onBlur={() => setHover(null)}
            >
              <g className="g-float" style={{ animationDelay: `${(i % 7) * 0.7}s` }}>
                <circle r={s.r * 2.6} fill={PALETTE[s.c]} opacity={0.28} filter="url(#g-glow)" />
                <circle r={s.r} fill={PALETTE[s.c]} filter="url(#g-glow)" />
                <circle r={s.r * 0.55} fill="#fff" />
                {big && (
                  <path
                    d={`M${-s.r * 2.4} 0H${s.r * 2.4}M0 ${-s.r * 2.4}V${s.r * 2.4}`}
                    stroke="#fff"
                    strokeWidth={0.6}
                    opacity={0.55}
                  />
                )}
                {selected === s.word && (
                  <circle r={s.r + 6} fill="none" stroke="#fff" strokeWidth={1.2} strokeDasharray="3 3" className="g-spin" />
                )}
                <text
                  y={s.r + (compact ? 11 : 15)}
                  textAnchor="middle"
                  fontSize={(compact ? 9 : 11) + Math.sqrt(s.r) * (compact ? 2 : 2.8)}
                  fontWeight={s.r > 5 ? 700 : 500}
                  fill="#fff"
                  fillOpacity={s.r > 5 ? 0.95 : 0.72}
                  style={{ fontFamily: "var(--sans)", paintOrder: "stroke", letterSpacing: "-0.01em" }}
                  stroke="#05051a"
                  strokeWidth={3}
                  strokeOpacity={0.6}
                >
                  {s.word}
                </text>
              </g>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
