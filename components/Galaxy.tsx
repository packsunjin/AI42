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
/** 어두운 바탕용 차분한 색 (노션·옵시디언 다크 모드 결) */
const PALETTE = ["#529cca", "#9a6dd7", "#e255a1", "#4dab9a", "#ffa344", "#ff7369", "#c4a46a", "#7fb069"];
const GOLD = "#ffdc49";
const BG = "#1e1e1e";
/** 이미지로 저장할 때도 같은 글꼴이 되도록 CSS 변수 대신 글꼴 이름을 직접 쓴다 */
const FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

type Star = { id: number; word: string; n: number; r: number; c: string; group: string; goal: boolean; lonely: boolean; x: number; y: number; z: number };

type Pt = { x: number; y: number };
/** 두 별 사이 가운데 (관계 이름 자리) */
function mid(a: Pt, b: Pt) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
function arc(a: Pt, b: Pt) {
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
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
      r: k.goal ? 8 : 3 + Math.sqrt(k.n / top) * 6,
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
  visible,
  fresh,
  query = "",
}: {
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

      <rect width={W} height={H} fill={BG} />

      {/* 배경 별: 가까운 별일수록 더 많이 밀려서(시차) 깊이감 */}
      <g aria-hidden>
        {bg.map((s, i) => (
          <circle
            key={i}
            cx={wrap(s.x + rot.yaw * k3 * 140 * s.d, W)}
            cy={wrap(s.y - rot.pitch * k3 * 90 * s.d, H)}
            r={s.s * 0.8}
            fill="#fff"
            opacity={0.08 + s.d * 0.12}
          />
        ))}
      </g>


      <g aria-hidden>
        {graph.edges.map((e, i) => {
          const on = focus !== null && (e.a === focus || e.b === focus);
          const depth = (near01(P[e.a].z) + near01(P[e.b].z)) / 2;
          const goalEdge = stars[e.a].goal || stars[e.b].goal;
          return (
            <path
              key={i}
              d={arc(P[e.a], P[e.b])}
              fill="none"
              className="g-fade"
              stroke={on ? stars[focus!].c : goalEdge ? GOLD : "#ffffff"}
              strokeWidth={(0.6 + (e.w / maxW) * 1.2) * (0.7 + depth * 0.3)}
              strokeLinecap="round"
              strokeDasharray={goalEdge ? "2 4" : undefined}
              style={{
                opacity:
                  gone(e.a) || gone(e.b)
                    ? 0
                    : focus === null
                      ? (0.1 + (e.w / maxW) * 0.16) * (0.6 + depth * 0.4) * (q ? 0.4 : 1)
                      : on
                        ? 0.8
                        : 0.03,
              }}
            />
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
                fontSize={13}
                fontWeight={500}
                fill="#9b9b9b"
                opacity={focus !== null && !ids.some((i) => near.has(i)) ? 0.2 : 0.9}
                style={{ fontFamily: FONT }}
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
                fill="#dcddde"
                style={{ fontFamily: FONT, paintOrder: "stroke" }}
                stroke={BG}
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
              <circle r={Math.max(r, 8)} fill="transparent" />
              <circle r={r} fill={s.c} stroke={focus === i ? "#fff" : BG} strokeWidth={focus === i ? 1.5 : 1} />
              {s.goal && <circle r={r + 4} fill="none" stroke={GOLD} strokeOpacity={0.6} />}
              {fresh?.has(s.word) && !gone(i) && <circle r={r + 4} fill="none" stroke={s.c} strokeWidth={2} className="g-born" />}
              {hits.includes(i) && <circle r={r + 6} fill="none" stroke="#fff" strokeWidth={1.5} />}
              {s.lonely && <circle r={r + 4} fill="none" stroke="#9b9b9b" strokeOpacity={0.7} strokeDasharray="2 3" />}
              {selected === s.word && (
                <circle r={r + 5} fill="none" stroke="#fff" strokeWidth={1.5} />
              )}
              {!(narrow && s.r < 4.6 && !s.goal && !near.has(i)) && <text
                y={r + (compact ? 11 : 15) * p.s * ls}
                textAnchor="middle"
                fontSize={((compact ? 9 : 11) + Math.sqrt(s.r) * (compact ? 1.4 : 1.9)) * p.s * ls}
                fontWeight={s.r > 5 ? 600 : 400}
                fill={s.goal ? GOLD : "#dcddde"}
                fillOpacity={s.r > 5 ? 1 : 0.8}
                style={{ fontFamily: FONT, paintOrder: "stroke" }}
                stroke={BG}
                strokeWidth={3}
              >
                {s.goal ? `진로: ${s.word}` : s.word}
              </text>}
            </g>
          );
        })}
      </g>

      {hover !== null && !compact && !gone(hover) && (
        <g aria-hidden pointerEvents="none" transform={`translate(${Math.min(P[hover].x + 18, W - 170)} ${Math.max(P[hover].y - 66, 8)})`}>
          <rect width={158} height={54} rx={6} fill="#2a2a2a" stroke="#3a3a3a" />
          <text x={12} y={22} fontSize={14} fontWeight={700} fill="#fff" style={{ fontFamily: FONT }}>
            {stars[hover].goal ? `진로: ${stars[hover].word}` : stars[hover].word}
          </text>
          <text x={12} y={41} fontSize={12} fill="#9b9b9b" style={{ fontFamily: FONT }}>
            {stars[hover].goal ? "" : `${stars[hover].n}번 나옴, `}이어진 별 {degree[hover]}개
          </text>
        </g>
      )}
    </svg>
  );
}
