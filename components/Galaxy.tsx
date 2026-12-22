"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3-force";
import { aiGraph, keywordGraph, type Graph } from "@/lib/keywords";
import type { AnalysisT } from "@/lib/galaxyAi";

/**
 * 키워드 우주 (반 3D)
 * - 많이 쓴 낱말은 크고 밝은 별, 같은 문장에 함께 나온 낱말은 별자리 선으로 잇는다.
 * - 서로 자주 엮인 무리(또는 쓴 사람)는 같은 색 성운으로 감싼다.
 * - 진로를 넣으면 가운데에 진로 별이 뜨고, 아무것과도 안 이어진 별은 점선 고리(외톨이 별)로 표시한다.
 * - 끌거나 손가락으로 쓸면 돌아가고, 가만히 두면 천천히 혼자 돈다.
 */
const PALETTE = ["#7aa2ff", "#c084fc", "#f472b6", "#5eead4", "#fbbf24", "#60a5fa", "#fb923c", "#a3e635"];
const GOLD = "#ffd84d";
/** 이미지로 저장할 때도 같은 글꼴이 되도록 CSS 변수 대신 글꼴 이름을 직접 쓴다 */
const FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

type Star = { id: number; word: string; n: number; r: number; c: string; group: string; goal: boolean; lonely: boolean; x: number; y: number; z: number };

type Pt = { x: number; y: number };
/** 별자리 선은 살짝 휘게: 두 별 사이 가운데에서 옆으로 비킨 점 */
function mid(a: Pt, b: Pt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { x: (a.x + b.x) / 2 - dy * 0.14, y: (a.y + b.y) / 2 + dx * 0.14 };
}
function arc(a: Pt, b: Pt) {
  const m = mid(a, b);
  // 2차 곡선의 조절점 = 곡선 위 가운데 점을 지나도록
  const cx = 2 * m.x - (a.x + b.x) / 2;
  const cy = 2 * m.y - (a.y + b.y) / 2;
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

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
      if (g.nodes[a].goal || g.nodes[b].goal) continue;
      if (g.nodes[b].n >= g.nodes[a].n && e.w > best[a].w) best[a] = { to: b, w: e.w };
    }
  }
  const root = (i: number, seen = new Set<number>()): number =>
    best[i].to < 0 || seen.has(i) ? i : (seen.add(i), root(best[i].to, seen));
  const roots = new Map<number, number>();
  return g.nodes.map((_, i) => {
    const r = root(i);
    if (!roots.has(r)) roots.set(r, roots.size);
    return roots.get(r)!;
  });
}

/** 외톨이 별(아무것과도 안 이어진 별)과 진로 별에 이어진 별 */
export function analyze(g: Graph) {
  const degree = g.nodes.map(() => 0);
  for (const e of g.edges) {
    degree[e.a]++;
    degree[e.b]++;
  }
  const gi = g.nodes.findIndex((k) => k.goal);
  const lonely = g.nodes.filter((k, i) => !k.goal && degree[i] === 0).map((k) => k.word);
  const goalLinks =
    gi < 0
      ? []
      : g.edges
          .filter((e) => e.a === gi || e.b === gi)
          .map((e) => ({ word: g.nodes[e.a === gi ? e.b : e.a].word, w: e.w }))
          .sort((a, b) => b.w - a.w);
  return { lonely, goalLinks, hasGoal: gi >= 0 };
}

function layout(
  g: Graph,
  W: number,
  H: number,
  colorOf: (word: string, cluster: number, group?: string) => { c: string; group: string },
): Star[] {
  const top = Math.max(1, ...g.nodes.filter((k) => !k.goal).map((k) => k.n));
  const cl = clusters(g);
  const { lonely } = analyze(g);
  const rand = seeded(7);
  const nodes = g.nodes.map((k, i) => {
    const { c, group } = k.goal ? { c: GOLD, group: "goal" } : colorOf(k.word, cl[i], k.group);
    return {
      id: i,
      word: k.word,
      n: k.n,
      goal: !!k.goal,
      lonely: lonely.includes(k.word),
      r: k.goal ? 9 : 2.2 + Math.sqrt(k.n / top) * 7,
      c,
      group,
      x: W / 2 + (rand() - 0.5) * W * 0.6,
      y: H / 2 + (rand() - 0.5) * H * 0.6,
      z: 0,
      ...(k.goal ? { fx: W / 2, fy: H / 2 } : {}),
    };
  });
  const links = g.edges.map((e) => ({ source: e.a, target: e.b, w: e.w }));
  const sim = forceSimulation(nodes)
    .force(
      "link",
      forceLink(links)
        .id((d) => (d as { id: number }).id)
        .distance((l) => 80 / Math.sqrt((l as { w: number }).w))
        .strength(0.55),
    )
    .force("charge", forceManyBody().strength(-170))
    .force("center", forceCenter(W / 2, H / 2))
    // 화면이 세로로 길면 가로로 더 세게 모아서, 화면 모양대로 퍼지게
    .force("x", forceX(W / 2).strength(0.06 * Math.max(1, H / W)))
    .force("y", forceY(H / 2).strength(0.06 * Math.max(1, W / H)))
    .force("collide", forceCollide<(typeof nodes)[number]>((d) => d.r + 14 + d.word.length * 3))
    .stop();
  for (let i = 0; i < 320; i++) sim.tick();
  // 무리마다 깊이를 달리 주어 입체감을 낸다
  const groups = [...new Set(nodes.map((d) => d.group))];
  const depth = Math.min(W, H) * 0.5;
  // 화면을 채우도록 크기 맞추기
  const mx = Math.max(1, ...nodes.map((d) => Math.abs(d.x - W / 2)));
  const my = Math.max(1, ...nodes.map((d) => Math.abs(d.y - H / 2)));
  const fit = Math.min((W * 0.4) / mx, (H * 0.38) / my, 2.4);
  return nodes.map((d) => {
    const band = d.goal ? 0 : ((groups.indexOf(d.group) % 3) - 1) * 0.45;
    return {
      ...d,
      x: (d.x - W / 2) * fit,
      y: (d.y - H / 2) * fit,
      z: d.goal ? 0 : (band + (rand() - 0.5) * 0.7) * depth,
    };
  });
}

export default function Galaxy({
  text,
  width = 800,
  height = 520,
  max = 28,
  selected,
  onSelect,
  compact = false,
  goal = "",
  owners,
  people,
  colorBy = "idea",
  flat = false,
  onFlatChange,
  ai,
  graph: given,
  cover = false,
  bare = false,
  visible,
  fresh,
  query = "",
}: {
  /** 칸을 꽉 채우고 넘치는 곳은 자른다 (첫 화면 배경) */
  cover?: boolean;
  /** 바탕 없이 별자리만 (제목 띠 뒤에 띄울 때) */
  bare?: boolean;
  /** 시간 여행: 이 낱말들만 보인다 (없으면 모두) */
  visible?: Set<string> | null;
  /** 시간 여행: 이번에 새로 태어난 별 */
  fresh?: Set<string> | null;
  /** 별 찾기: 이 글자가 들어간 별만 밝게 */
  query?: string;
  text: string;
  /** 이미 만든 별자리 (공유 화면: 문장 없이 낱말만 받는다) */
  graph?: Graph;
  width?: number;
  height?: number;
  max?: number;
  selected?: string | null;
  onSelect?: (word: string | null) => void;
  compact?: boolean;
  goal?: string;
  /** 낱말 → 가장 많이 쓴 사람 id */
  owners?: Record<string, number>;
  people?: Record<number, { name: string; h: number }>;
  colorBy?: "idea" | "person";
  /** true = 평면(읽기), false = 입체(둘러보기). 작은 미리보기는 늘 평면 */
  flat?: boolean;
  onFlatChange?: (flat: boolean) => void;
  /** AI 분석 결과가 있으면 낱말 세기 대신 개념 지도로 그린다 */
  ai?: AnalysisT | null;
}) {
  const W = width;
  const H = height;
  const graph = useMemo(
    () => given ?? (ai ? aiGraph(text, ai, goal) : keywordGraph(text, max, goal)),
    [given, text, max, goal, ai],
  );
  const sig =
    graph.nodes.map((k) => k.word + k.n).join(",") + "|" + graph.edges.map((e) => `${e.a}-${e.b}-${e.w}`).join(",") + colorBy + (ai ? "ai" : "");
  const stars = useMemo(
    () =>
      layout(graph, W, H, (word, cluster, aiGroup) => {
        if (colorBy === "person" && owners && people) {
          const p = people[owners[word]];
          return p ? { c: `hsl(${p.h} 85% 70%)`, group: "p" + owners[word] } : { c: "#9aa3c7", group: "none" };
        }
        if (aiGroup !== undefined) {
          const gi = Math.max(0, graph.groups?.findIndex((g) => g.name === aiGroup) ?? 0);
          return { c: PALETTE[gi % PALETTE.length], group: "g:" + aiGroup };
        }
        return { c: PALETTE[cluster % PALETTE.length], group: "c" + cluster };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sig, W, H],
  );

  /* ---- 입체 ↔ 평면 ----
   * t: 0 = 입체, 1 = 평면. 바뀔 때만 부드럽게 넘어가고, 평면이 되면 애니메이션을 멈춰 가볍게 둔다. */
  const target = compact || flat ? 1 : 0;
  const [rot, setRot] = useState({ yaw: -0.35, pitch: 0.18 });
  const [t, setT] = useState(target);
  const [hover, setHover] = useState<number | null>(null);
  const drag = useRef<{ x: number; y: number; moved: number } | null>(null);
  const tRef = useRef(target);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      tRef.current = target;
      setT(target);
      return;
    }
    let raf = 0;
    const from = tRef.current;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 600);
      const moving = p < 1 && from !== target;
      tRef.current = from + (target - from) * (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
      if (!moving) tRef.current = target;
      setT(tRef.current);
      const spin = target === 0 && !drag.current && hover === null;
      if (spin) setRot((r) => ({ ...r, yaw: r.yaw + 0.0016 }));
      if (moving || target === 0) raf = requestAnimationFrame(tick); // 평면에 다 닿으면 멈춘다
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, hover]);

  const f = Math.max(W, H) * 1.3;
  const k3 = 1 - t; // 입체 정도
  const cy = Math.cos(rot.yaw * k3);
  const sy = Math.sin(rot.yaw * k3);
  const cp = Math.cos(rot.pitch * k3);
  const sp = Math.sin(rot.pitch * k3);
  const project = (x: number, y: number, z0: number) => {
    const z = z0 * k3;
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;
    const s = f / (f + z2);
    return { x: W / 2 + x1 * s, y: H / 2 + y2 * s, s, z: z2 };
  };
  const P = stars.map((s) => project(s.x, s.y, s.z));
  const zs = P.map((p) => p.z);
  const zMin = Math.min(...zs, 0);
  const zMax = Math.max(...zs, 1);
  const near01 = (z: number) => 1 - k3 * ((z - zMin) / (zMax - zMin || 1)); // 1 = 가까움 (평면이면 모두 1)

  const bg = useMemo(() => {
    const r = seeded(42);
    return Array.from({ length: compact ? 70 : 180 }, () => ({ x: r() * W, y: r() * H, s: r() * 1.1 + 0.2, d: r() * 0.9 + 0.1, t: r() * 6 }));
  }, [W, H, compact]);
  const wrap = (v: number, m: number) => ((v % m) + m) % m;

  const gone = (i: number) => !!visible && !stars[i].goal && !visible.has(stars[i].word);
  const q = query.trim();
  const hits = q ? stars.filter((s) => s.word.includes(q)).map((s) => s.id) : [];
  const focus = hover ?? stars.find((s) => s.word === selected)?.id ?? null;
  const near = new Set<number>(hits);
  if (q && focus === null && !hits.length) near.add(-1); // 찾는 별이 없으면 모두 흐리게
  if (focus !== null) {
    near.add(focus);
    for (const e of graph.edges) {
      if (e.a === focus) near.add(e.b);
      if (e.b === focus) near.add(e.a);
    }
  }
  const dim = (i: number) => (focus !== null || q !== "") && !near.has(i);
  const degree = stars.map(() => 0);
  for (const e of graph.edges) {
    degree[e.a]++;
    degree[e.b]++;
  }
  const maxW = Math.max(1, ...graph.edges.map((e) => e.w));
  const groups = new Map<string, number[]>();
  stars.forEach((s, i) => !s.goal && groups.set(s.group, [...(groups.get(s.group) ?? []), i]));
  const order = stars.map((_, i) => i).sort((a, b) => P[b].z - P[a].z); // 먼 별부터 그린다

  const interactive = !compact;
  // 좁은 화면(휴대폰)에서는 글자를 조금 줄이고, 작은 별 이름은 고르거나 찾을 때만 보여 준다
  const narrow = !compact && W < 600;
  const ls = compact ? 1 : Math.max(0.74, Math.min(1, Math.min(W, H) / 640));
  const pick = (word: string) => onSelect?.(selected === word ? null : word);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio={cover ? "xMidYMid slice" : undefined}
      className={interactive ? "galaxy galaxy-3d" : "galaxy"}
      role="img"
      aria-label={`키워드 우주: ${stars
        .slice(0, 8)
        .map((s) => `${s.word} ${s.n}번`)
        .join(", ")}${interactive ? ". 끌거나 방향키로 돌려 볼 수 있어요." : ""}`}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              const k = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
              if (!k) return;
              e.preventDefault();
              setRot((r) => ({ yaw: r.yaw + k[0], pitch: Math.max(-1.1, Math.min(1.1, r.pitch + k[1])) }));
            }
          : undefined
      }
      onPointerDown={
        interactive
          ? (e) => {
              drag.current = { x: e.clientX, y: e.clientY, moved: 0 };
              (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
            }
          : undefined
      }
      onPointerMove={
        interactive
          ? (e) => {
              const d = drag.current;
              if (!d) return;
              const dx = e.clientX - d.x;
              const dy = e.clientY - d.y;
              d.x = e.clientX;
              d.y = e.clientY;
              d.moved += Math.abs(dx) + Math.abs(dy);
              if (d.moved > 6 && flat) onFlatChange?.(false); // 평면에서 끌면 다시 입체로
              setRot((r) => ({ yaw: r.yaw + dx * 0.008, pitch: Math.max(-1.1, Math.min(1.1, r.pitch - dy * 0.008)) }));
            }
          : undefined
      }
      onPointerUp={
        interactive
          ? (e) => {
              const d = drag.current;
              drag.current = null;
              if (d && d.moved < 6) {
                // 끌지 않고 누른 것: 그 자리의 별을 고른다
                const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-word]");
                const w = el?.getAttribute("data-word");
                if (w) pick(w);
              }
            }
          : undefined
      }
      onPointerCancel={() => (drag.current = null)}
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
        <radialGradient id="g-halo">
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.55} />
          <stop offset="35%" stopColor="currentColor" stopOpacity={0.16} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
        </radialGradient>
        <linearGradient id="g-spike">
          <stop offset="0%" stopColor="#fff" stopOpacity={0} />
          <stop offset="50%" stopColor="#fff" stopOpacity={0.95} />
          <stop offset="100%" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <linearGradient id="g-spike-v" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity={0} />
          <stop offset="50%" stopColor="#fff" stopOpacity={0.95} />
          <stop offset="100%" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        {graph.edges.map((e, i) => (
          <linearGradient key={i} id={`g-e${i}`} gradientUnits="userSpaceOnUse" x1={P[e.a].x} y1={P[e.a].y} x2={P[e.b].x} y2={P[e.b].y}>
            <stop offset="0%" stopColor={stars[e.a].c} />
            <stop offset="100%" stopColor={stars[e.b].c} />
          </linearGradient>
        ))}
      </defs>

      {!bare && <rect width={W} height={H} fill="url(#g-space)" />}

      {/* 배경 별: 가까운 별일수록 더 많이 밀려서(시차) 깊이감 */}
      <g aria-hidden display={bare ? "none" : undefined}>
        {bg.map((s, i) => (
          <circle
            key={i}
            cx={wrap(s.x + rot.yaw * k3 * 140 * s.d, W)}
            cy={wrap(s.y - rot.pitch * k3 * 90 * s.d, H)}
            r={s.s}
            fill="#fff"
            className="g-twinkle"
            style={{ animationDelay: `${s.t}s` }}
          />
        ))}
      </g>

      <g aria-hidden filter="url(#g-nebula)" style={{ mixBlendMode: "screen" }}>
        {[...groups].map(([key, all]) => {
          // 시간 여행 중이면 그때 떠 있던 별로만 성운을 만든다
          const ids = all.some((i) => !gone(i)) ? all.filter((i) => !gone(i)) : all;
          const cx = ids.reduce((t, i) => t + P[i].x, 0) / ids.length;
          const cyy = ids.reduce((t, i) => t + P[i].y, 0) / ids.length;
          const spread = Math.max(40, ...ids.map((i) => Math.hypot(P[i].x - cx, P[i].y - cyy)));
          return (
            <g key={key} className="g-fade" style={{ opacity: all.every(gone) ? 0 : focus !== null && !ids.some((i) => near.has(i)) ? 0.25 : 1 }}>
              <ellipse cx={cx} cy={cyy} rx={spread * 1.1} ry={spread * 0.8} fill={stars[ids[0]].c} opacity={0.2} />
              {ids.filter((i) => !gone(i)).map((i) => (
                <circle key={i} cx={P[i].x} cy={P[i].y} r={stars[i].r * 5 * P[i].s} fill={stars[i].c} opacity={0.16} />
              ))}
            </g>
          );
        })}
        {stars.some((s) => s.goal) && (
          <circle cx={P[stars.length - 1].x} cy={P[stars.length - 1].y} r={70} fill={GOLD} opacity={0.18} />
        )}
      </g>

      <g aria-hidden>
        {graph.edges.map((e, i) => {
          const on = focus !== null && (e.a === focus || e.b === focus);
          const depth = (near01(P[e.a].z) + near01(P[e.b].z)) / 2;
          const goalEdge = stars[e.a].goal || stars[e.b].goal;
          return (
            <g key={i}>
            <path
              d={arc(P[e.a], P[e.b])}
              fill="none"
              className={goalEdge ? "g-fade" : "g-fade g-draw"}
              pathLength={goalEdge ? undefined : 1}
              stroke={`url(#g-e${i})`}
              strokeWidth={(0.5 + (e.w / maxW) * 2) * (0.6 + depth * 0.6) * (goalEdge ? 1.4 : 1)}
              strokeLinecap="round"
              strokeDasharray={goalEdge ? "1 5" : undefined}
              style={{
                opacity:
                  gone(e.a) || gone(e.b)
                    ? 0
                    : focus === null
                      ? (0.18 + (e.w / maxW) * 0.4) * (0.5 + depth * 0.6) * (q ? 0.4 : 1)
                      : on
                        ? 0.95
                        : 0.05,
                animationDelay: goalEdge ? undefined : `${0.5 + (i % 24) * 0.05}s`,
              }}
            />
            {!goalEdge && !(gone(e.a) || gone(e.b)) && (focus === null || on) && (
              <path
                d={arc(P[e.a], P[e.b])}
                fill="none"
                pathLength={1}
                className="g-flow"
                stroke="#fff"
                strokeWidth={(0.8 + (e.w / maxW) * 1.6) * (0.6 + depth * 0.6) * (on ? 1.4 : 1)}
                strokeLinecap="round"
                filter="url(#g-glow)"
                style={{ opacity: (on ? 0.95 : 0.35 + (e.w / maxW) * 0.45) * (q ? 0.4 : 1), animationDelay: `${-(i * 0.37) % 4}s`, animationDuration: `${2.6 + (i % 5) * 0.5}s` }}
              />
            )}
            </g>
          );
        })}
      </g>

      {/* AI 생각 묶음 이름 */}
      {!compact && (
        <g aria-hidden>
          {[...groups].map(([key, ids]) => {
            if (!key.startsWith("g:")) return null;
            const cx = ids.reduce((t, i) => t + P[i].x, 0) / ids.length;
            const top = Math.min(...ids.map((i) => P[i].y));
            return (
              <text
                key={key}
                x={cx}
                y={top - 34}
                textAnchor="middle"
                fontSize={15}
                fontWeight={700}
                fill={stars[ids[0]].c}
                opacity={focus !== null && !ids.some((i) => near.has(i)) ? 0.2 : 0.9}
                style={{ fontFamily: FONT, letterSpacing: "0.04em" }}
              >
                {key.slice(2)}
              </text>
            );
          })}
        </g>
      )}
      {/* 고른 별의 관계 이름 */}
      {focus !== null && !compact && (
        <g aria-hidden>
          {graph.edges
            .filter((e) => e.label && (e.a === focus || e.b === focus))
            .map((e, i) => (
              <text
                key={i}
                x={mid(P[e.a], P[e.b]).x}
                y={mid(P[e.a], P[e.b]).y - 4}
                textAnchor="middle"
                fontSize={12}
                fill="#e8e8ff"
                style={{ fontFamily: FONT, paintOrder: "stroke" }}
                stroke="#05051a"
                strokeWidth={4}
              >
                {e.label}
              </text>
            ))}
        </g>
      )}

      <g>
        {order.map((i) => {
          const s = stars[i];
          const p = P[i];
          const depth = near01(p.z);
          const r = s.r * p.s;
          const big = s.goal || s.r > 6;
          return (
            <g
              key={s.word}
              data-word={s.word}
              transform={`translate(${p.x} ${p.y})`}
              className="g-fade"
              style={{
                cursor: onSelect ? "pointer" : undefined,
                opacity: gone(i) ? 0 : (dim(i) ? 0.2 : 1) * (0.45 + depth * 0.55),
                pointerEvents: gone(i) ? "none" : undefined,
              }}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onClick={interactive ? undefined : () => pick(s.word)}
            >
              <g className="g-pop" style={{ animationDelay: `${0.15 + (order.indexOf(i) % 30) * 0.045}s` }}>
              <circle r={r * 7} fill={`url(#g-halo)`} style={{ color: s.c }} opacity={0.55} />
              {big && <circle r={r * 1.6} fill="none" stroke={s.c} strokeWidth={1.2} className="g-pulse" style={{ animationDelay: `${(i % 7) * 0.4}s` }} />}
              <circle r={r * 2.6} fill={s.c} opacity={0.32} filter="url(#g-glow)" />
              <circle r={r} fill={s.c} filter="url(#g-glow)" data-core="" />
              <circle r={r * 0.55} fill="#fff" />
              {big && (
                <g className="g-flare" style={{ animationDelay: `${(i % 5) * 0.7}s` }}>
                  <path d={`M${-r * 9} 0H${r * 9}`} stroke="url(#g-spike)" strokeWidth={1.1} />
                  <path d={`M0 ${-r * 9}V${r * 9}`} stroke="url(#g-spike-v)" strokeWidth={1.1} />
                  {s.goal && <path d={`M${-r * 2} ${-r * 2}L${r * 2} ${r * 2}M${r * 2} ${-r * 2}L${-r * 2} ${r * 2}`} stroke={GOLD} strokeWidth={0.7} opacity={0.7} />}
                </g>
              )}
              {hover === i && !compact && <circle r={r + 4} fill="none" stroke="#fff" strokeWidth={1.4} className="g-ripple" />}
              </g>
              {fresh?.has(s.word) && !gone(i) && <circle r={r + 4} fill="none" stroke={s.c} strokeWidth={2} className="g-born" />}
              {hits.includes(i) && <circle r={r + 6} fill="none" stroke="#fff" strokeWidth={1.5} />}
              {s.lonely && <circle r={r + 5} fill="none" stroke="#fff" strokeOpacity={0.55} strokeDasharray="2 3" />}
              {selected === s.word && (
                <circle r={r + 7} fill="none" stroke="#fff" strokeWidth={1.3} strokeDasharray="3 3" className="g-spin" />
              )}
              {!(narrow && s.r < 4.6 && !s.goal && !near.has(i)) && <text
                y={r + (compact ? 11 : 15) * p.s * ls}
                textAnchor="middle"
                fontSize={((compact ? 9 : 11) + Math.sqrt(s.r) * (compact ? 2 : 2.8)) * p.s * ls}
                fontWeight={s.r > 5 ? 700 : 500}
                fill={s.goal ? GOLD : "#fff"}
                fillOpacity={s.r > 5 ? 0.95 : 0.75}
                style={{ fontFamily: FONT, paintOrder: "stroke", letterSpacing: "-0.01em" }}
                stroke="#05051a"
                strokeWidth={3}
                strokeOpacity={0.6}
              >
                {s.goal ? `진로: ${s.word}` : s.word}
              </text>}
            </g>
          );
        })}
      </g>

      {hover !== null && !compact && !gone(hover) && (
        <g aria-hidden pointerEvents="none" transform={`translate(${Math.min(P[hover].x + 18, W - 170)} ${Math.max(P[hover].y - 66, 8)})`}>
          <rect width={158} height={54} rx={10} fill="#0d0b2a" fillOpacity={0.92} stroke={stars[hover].c} strokeOpacity={0.6} />
          <text x={12} y={22} fontSize={14} fontWeight={700} fill="#fff" style={{ fontFamily: FONT }}>
            {stars[hover].goal ? `진로: ${stars[hover].word}` : stars[hover].word}
          </text>
          <text x={12} y={41} fontSize={12} fill="#b9b7ec" style={{ fontFamily: FONT }}>
            {stars[hover].goal ? "" : `${stars[hover].n}번 나옴, `}이어진 별 {degree[hover]}개
          </text>
        </g>
      )}
    </svg>
  );
}
