"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3-force";
import { aiGraph, keywordGraph, type Graph } from "@/lib/keywords";
import type { AnalysisT } from "@/lib/galaxyAi";
import type { View } from "./Cosmos";
import { rgb } from "@/lib/starGl";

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
  // 가로세로를 따로 맞춰 칸 모양대로 채운다 (한쪽이 다른 쪽의 1.5배를 넘지 않게: 별자리 모양이 너무 찌그러지지 않게)
  const fx0 = Math.min((W * 0.4) / mx, 2.4);
  const fy0 = Math.min((H * 0.38) / my, 2.4);
  const fitX = Math.min(fx0, fy0 * 1.5);
  const fitY = Math.min(fy0, fx0 * 1.5);
  return nodes.map((d) => {
    const band = d.goal ? 0 : ((groups.indexOf(d.group) % 3) - 1) * 0.45;
    return {
      ...d,
      x: (d.x - W / 2) * fitX,
      y: (d.y - H / 2) * fitY,
      z: d.goal ? 0 : (band + (rand() - 0.5) * 0.7) * depth,
    };
  });
}

/** 카메라 앞에 놓인 자리 (확대, 이동 전). k = 입체 정도 */
function turn(x: number, y: number, z0: number, yaw: number, pitch: number, k: number, f: number) {
  const z = z0 * k;
  const cy = Math.cos(yaw * k);
  const sy = Math.sin(yaw * k);
  const cp = Math.cos(pitch * k);
  const sp = Math.sin(pitch * k);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const y2 = y * cp - z1 * sp;
  const z2 = y * sp + z1 * cp;
  const s = f / (f + z2);
  return { x: x1 * s, y: y2 * s, s, z: z2 };
}
/** 0.5px 단위로. 글자 크기가 매 장면 조금씩 바뀌면 브라우저가 글자를 매번 새로 재서 느리다 */
const half = (v: number) => Math.round(v * 2) / 2;
const HOME = { z: 1, x: 0, y: 0 };

export default function Galaxy({
  text,
  width = 800,
  height = 520,
  max = 28,
  selected,
  onSelect,
  compact = false,
  goal = "",
  skip,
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
  view,
  aim = null,
  aimZoom = 1.35,
  aimY = 0,
}: {
  /** 뒤에 도는 은하(Cosmos)와 함께 쓰는 카메라 */
  view?: RefObject<View>;
  /** 이 별로 날아간다 */
  aim?: string | null;
  aimZoom?: number;
  /** 날아간 별을 가운데에서 얼마나 내려 둘지 (화면 높이의 몇 배) */
  aimY?: number;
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
  /** 키워드로 안 볼 이름들 (모둠원) */
  skip?: string[];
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
  const skipKey = (skip ?? []).join(",");
  const graph = useMemo(
    () => given ?? (ai ? aiGraph(text, ai, goal) : keywordGraph(text, max, goal, skipKey ? skipKey.split(",") : [])),
    [given, text, max, goal, ai, skipKey],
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
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const drag = useRef<{ x: number; y: number; moved: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const tRef = useRef(target);
  const rotRef = useRef(rot);
  rotRef.current = rot;
  const f = Math.max(W, H) * 1.3;

  /* ---- 카메라: 휠과 두 손가락으로 확대, 고른 별로는 스스로 날아간다 ---- */
  const [cam, setCam] = useState(HOME);
  const camRef = useRef(HOME);
  const goalCam = useRef(HOME);
  const free = useRef(false); // 직접 확대한 뒤에는 별을 따라가지 않는다
  const [nudge, setNudge] = useState(0);
  const seen = useRef(true);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => {
      seen.current = e.isIntersecting;
      svgRef.current?.toggleAttribute("data-off", !e.isIntersecting); // 화면 밖이면 반짝임도 쉰다 (느린 폰에서 글 칠 힘을 남긴다)
    }, { rootMargin: "80px" });
    io.observe(svgRef.current!);
    return () => io.disconnect();
  }, []);
  const aimStar = aim ? stars.find((s) => s.word === aim) : undefined;
  useEffect(() => {
    free.current = false;
    goalCam.current = HOME;
  }, [aim]);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let idle = 0;
    let last = 0;
    const from = tRef.current;
    const start = performance.now();
    const tick = (now: number) => {
      // 안 보일 때(화면 밖이거나 우주 화면 뒤), 늦게 받는 창을 받는 동안(components/Later.tsx)은 돌리지 않는다
      const root = document.documentElement;
      if (!seen.current || (!view && root.classList.contains("in-space")) || root.dataset.wait) {
        last = 0;
        idle = window.setTimeout(() => (raf = requestAnimationFrame(tick)), 300);
        return;
      }
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      const p = still ? 1 : Math.min(1, Math.max(0, now - start) / 600);
      const moving = p < 1 && from !== target;
      tRef.current = moving ? from + (target - from) * (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2) : target;
      setT(tRef.current);
      const spin = !still && target === 0 && !drag.current && hover === null && !document.documentElement.classList.contains("calm"); // 느린 기기면 돌리지 않는다 (Calm.tsx)
      if (spin) setRot((r) => ({ ...r, yaw: r.yaw + dt * 0.1 }));
      let to = goalCam.current;
      if (aimStar && !free.current) {
        const q = turn(aimStar.x, aimStar.y, aimStar.z, rotRef.current.yaw, rotRef.current.pitch, 1 - tRef.current, f);
        to = { z: aimZoom, x: -q.x * aimZoom, y: -q.y * aimZoom + aimY * H };
      }
      const c = camRef.current;
      const g = still ? 1 : 1 - Math.exp(-dt * (free.current ? 12 : 3));
      const next = { z: c.z + (to.z - c.z) * g, x: c.x + (to.x - c.x) * g, y: c.y + (to.y - c.y) * g };
      const flying = Math.abs(next.z - c.z) > 0.0004 || Math.abs(next.x - c.x) + Math.abs(next.y - c.y) > 0.04;
      if (flying) {
        camRef.current = next;
        setCam(next);
      }
      if (moving || flying || spin) raf = requestAnimationFrame(tick); // 다 닿으면 멈춘다
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(idle);
    };
  }, [target, hover, aimStar, aimZoom, aimY, nudge, f, H]);

  const zoomAt = (k: number, cx: number, cy: number) => {
    const box = svgRef.current!.getBoundingClientRect();
    const c = free.current ? goalCam.current : camRef.current;
    const z = Math.max(0.6, Math.min(5, c.z * k));
    const mx = cx - box.left - box.width / 2;
    const my = cy - box.top - box.height / 2;
    goalCam.current = z === c.z ? c : { z, x: mx - ((mx - c.x) * z) / c.z, y: my - ((my - c.y) * z) / c.z };
    free.current = true;
    setNudge((n) => n + 1);
  };
  const zoomRef = useRef(zoomAt);
  zoomRef.current = zoomAt;
  const zoomable = !!view;
  const goHome = () => {
    goalCam.current = HOME;
    free.current = true;
    setNudge((n) => n + 1);
  };
  /* 은하(WebGL)가 켜져 있으면 별, 선, 성운은 은하가 그린다. 여기는 이름과 누르는 자리만 남아 훨씬 가볍다 */
  const [gl, setGl] = useState(false);
  useEffect(() => {
    if (!view) return;
    const v = view.current;
    v.onGl = setGl;
    setGl(v.gl);
    v.home = goHome;
    v.zoomBy = (k) => {
      const box = svgRef.current!.getBoundingClientRect();
      zoomRef.current(k, box.left + box.width / 2, box.top + box.height / 2);
    };
    return () => {
      v.onGl = v.home = v.zoomBy = undefined;
    };
  }, [view]);
  useEffect(() => {
    const el = svgRef.current;
    if (!el || !zoomable) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey && !el.closest(".space")) return; // 공유 페이지에서는 휠이 화면을 내린다
      e.preventDefault();
      zoomRef.current(Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoomable]);
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  const k3 = 1 - t; // 입체 정도
  const grow = Math.sqrt(cam.z);
  const project = (x: number, y: number, z0: number) => {
    const q = turn(x, y, z0, rot.yaw, rot.pitch, k3, f);
    return { x: W / 2 + cam.x + q.x * cam.z, y: H / 2 + cam.y + q.y * cam.z, s: q.s * grow, z: q.z };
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
  const focus = hover ?? stars.find((s) => s.word === (selected ?? aim))?.id ?? null;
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
  const hues = new Map([...new Set(stars.map((s) => s.c)), GOLD].map((c, k) => [c, k]));
  const halo = (c: string) => `url(#${uid}h${hues.get(c)})`;
  const groups = new Map<string, number[]>();
  stars.forEach((s, i) => !s.goal && groups.set(s.group, [...(groups.get(s.group) ?? []), i]));
  /* 그리는 순서가 바뀌면 브라우저가 등장 효과를 처음부터 다시 튼다. 그래서 다 나올 때까지는 순서를 지키고, 그 뒤에는 효과를 끈다 */
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSettled(true), 4500);
    return () => clearTimeout(id);
  }, []);
  const order = stars.map((_, i) => i);
  if (settled) order.sort((a, b) => P[b].z - P[a].z); // 먼 별부터 그린다

  /* 선 하나의 굵기와 밝기 */
  const look = (e: Graph["edges"][number]) => {
    const on = focus !== null && (e.a === focus || e.b === focus);
    const depth = (near01(P[e.a].z) + near01(P[e.b].z)) / 2;
    const goalEdge = stars[e.a].goal || stars[e.b].goal;
    return {
      on,
      depth,
      goalEdge,
      w: (0.5 + (e.w / maxW) * 2) * (0.6 + depth * 0.6) * (goalEdge ? 1.4 : 1),
      a: gone(e.a) || gone(e.b) ? 0 : focus === null ? (0.18 + (e.w / maxW) * 0.4) * (0.5 + depth * 0.6) * (q ? 0.4 : 1) : on ? 0.95 : 0.05,
    };
  };
  const alpha = (i: number) => {
    const depth = 0.45 + near01(P[i].z) * 0.55;
    // 0.05 단위로: 매 장면 바뀌면 서서히 바뀌는 효과가 끝없이 다시 시작돼 느리다
    return gone(i) ? 0 : Math.round((dim(i) ? 0.2 * depth : near.has(i) ? 1 : depth) * 20) / 20;
  };
  /* 성운 하나의 자리와 크기. 시간 여행 중이면 그때 떠 있던 별로만 만든다 */
  const cloud = (all: number[]) => {
    const ids = all.some((i) => !gone(i)) ? all.filter((i) => !gone(i)) : all;
    const cx = ids.reduce((t, i) => t + P[i].x, 0) / ids.length;
    const cy = ids.reduce((t, i) => t + P[i].y, 0) / ids.length;
    const spread = Math.max(40, ...ids.map((i) => Math.hypot(P[i].x - cx, P[i].y - cy)));
    return { ids, cx, cy, spread, a: all.every(gone) ? 0 : focus !== null && !ids.some((i) => near.has(i)) ? 0.25 : 1 };
  };
  const plump = gl ? (W < 600 ? 1.15 : 1.55) : 1; // 은하가 그리는 별은 표면이 보이도록 조금 크게
  const paints = useMemo(() => new Map([...new Set(stars.map((s) => s.c)), GOLD].map((c) => [c, rgb(c)])), [stars]);

  const nova = selected ?? aim;
  const novaAt = nova ? stars.findIndex((s) => s.word === nova) : -1;
  const lastNova = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!view) return;
    const v = view.current;
    Object.assign(v, { yaw: rot.yaw, pitch: rot.pitch, k: k3, zoom: cam.z, px: cam.x, py: cam.y, f, size: Math.max(W, H) });
    if (v.gl) {
      const mx = W / 2;
      const my = H / 2;
      const far = stars.map((_, i) => i).sort((a, b) => P[b].z - P[a].z);
      v.stars = far.map((i) => [stars[i], i] as const).map(([s, i]) => ({ id: s.word, x: P[i].x - mx, y: P[i].y - my, r: s.r * P[i].s * plump, c: paints.get(s.c)!, a: alpha(i) < 0.45 ? alpha(i) : 0.6 + 0.4 * alpha(i), big: s.goal || s.r > 6 }));
      v.links = graph.edges.map((e) => {
        const [a, b] = [P[e.a], P[e.b]];
        const m = mid(a, b);
        const l = look(e);
        return {
          id: `${stars[e.a].word}-${stars[e.b].word}`,
          x1: a.x - mx, y1: a.y - my, x2: b.x - mx, y2: b.y - my,
          cx: 2 * m.x - (a.x + b.x) / 2 - mx, cy: 2 * m.y - (a.y + b.y) / 2 - my,
          c1: paints.get(stars[e.a].c)!, c2: paints.get(stars[e.b].c)!,
          w: l.w, a: l.a, dots: l.goalEdge, on: l.on,
        };
      });
      v.clouds = [...groups].map(([key, all]) => {
        const g = cloud(all);
        return { id: key, x: g.cx - mx, y: g.cy - my, rx: g.spread * 1.9, ry: g.spread * 1.6, c: paints.get(stars[g.ids[0]].c)!, a: 0.3 * g.a };
      });
    }
    if (novaAt >= 0) {
      v.shock.x = P[novaAt].x - W / 2;
      v.shock.y = P[novaAt].y - H / 2;
      if (lastNova.current !== nova) v.shock.id++;
    }
    lastNova.current = novaAt >= 0 ? nova : null;
  });

  const interactive = !compact;
  // 좁은 화면(휴대폰)에서는 글자를 조금 줄이고, 작은 별 이름은 고르거나 찾을 때만 보여 준다
  const narrow = !compact && W < 600;
  const ls = compact ? 1 : Math.max(0.74, Math.min(1, Math.min(W, H) / 640));
  const pick = (word: string) => onSelect?.(selected === word ? null : word);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio={cover ? "xMidYMid slice" : undefined}
      className={`galaxy${interactive ? " galaxy-3d" : ""}${settled ? " settled" : ""}`}
      role="img"
      aria-label={`키워드 우주: ${stars
        .slice(0, 8)
        .map((s) => `${s.word} ${s.n}번`)
        .join(", ")}${interactive ? ". 끌거나 방향키로 돌려 볼 수 있어요." : ""}`}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              const k = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
              if (!k) return;
              e.preventDefault();
              setRot((r) => ({ yaw: r.yaw + k[0], pitch: Math.max(-1.1, Math.min(1.1, r.pitch + k[1])) }));
            }
          : undefined
      }
      onPointerDown={
        interactive
          ? (e) => {
              fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
              drag.current = { x: e.clientX, y: e.clientY, moved: fingers.current.size > 1 ? 99 : 0 };
              (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
            }
          : undefined
      }
      onPointerMove={
        interactive
          ? (e) => {
              const d = drag.current;
              if (!d) return;
              const all = fingers.current;
              if (zoomable && all.size === 2 && all.has(e.pointerId)) {
                const [a, b] = [...all.values()];
                const was = Math.hypot(a.x - b.x, a.y - b.y);
                all.set(e.pointerId, { x: e.clientX, y: e.clientY });
                const [c, g] = [...all.values()];
                zoomAt(Math.hypot(c.x - g.x, c.y - g.y) / Math.max(1, was), (c.x + g.x) / 2, (c.y + g.y) / 2);
                d.x = e.clientX;
                d.y = e.clientY;
                return;
              }
              const dx = e.clientX - d.x;
              const dy = e.clientY - d.y;
              d.x = e.clientX;
              d.y = e.clientY;
              d.moved += Math.abs(dx) + Math.abs(dy);
              if (d.moved > 6 && flat) onFlatChange?.(false); // 평면에서 끌면 다시 입체로
              // 앞쪽 별이 손가락을 따라온다. 가까이 갔을수록 조금씩 돈다
              const g = 0.005 / Math.max(1, camRef.current.z);
              setRot((r) => ({ yaw: r.yaw - dx * g, pitch: Math.max(-1.1, Math.min(1.1, r.pitch + dy * g)) }));
            }
          : undefined
      }
      onPointerUp={
        interactive
          ? (e) => {
              const d = drag.current;
              fingers.current.delete(e.pointerId);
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
      onPointerCancel={(e) => {
        fingers.current.delete(e.pointerId);
        drag.current = null;
      }}
      onDoubleClick={
        zoomable
          ? goHome
          : undefined
      }
      onMouseLeave={() => setHover(null)}
    >
      <defs>
        <radialGradient id={`${uid}space`} cx="50%" cy="45%" r="75%">
          <stop offset="0%" stopColor="#1a1440" />
          <stop offset="55%" stopColor="#0b0b24" />
          <stop offset="100%" stopColor="#04040d" />
        </radialGradient>
        {[...hues].map(([c, k]) => (
          <radialGradient key={c} id={`${uid}h${k}`}>
            <stop offset="0%" stopColor={c} stopOpacity={1} />
            <stop offset="18%" stopColor={c} stopOpacity={0.55} />
            <stop offset="45%" stopColor={c} stopOpacity={0.16} />
            <stop offset="100%" stopColor={c} stopOpacity={0} />
          </radialGradient>
        ))}
        <radialGradient id={`${uid}ray`}>
          <stop offset="0%" stopColor="#fff" stopOpacity={1} />
          <stop offset="30%" stopColor="#fff" stopOpacity={0.45} />
          <stop offset="100%" stopColor="#fff" stopOpacity={0} />
        </radialGradient>
        {!gl && graph.edges.map((e, i) => (
          <linearGradient key={i} id={`${uid}e${i}`} gradientUnits="userSpaceOnUse" x1={P[e.a].x} y1={P[e.a].y} x2={P[e.b].x} y2={P[e.b].y}>
            <stop offset="0%" stopColor={stars[e.a].c} />
            <stop offset="100%" stopColor={stars[e.b].c} />
          </linearGradient>
        ))}
      </defs>

      {!bare && <rect width={W} height={H} fill={`url(#${uid}space)`} />}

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

      <g aria-hidden>
        {!gl && [...groups].map(([key, all]) => {
          const { ids, cx, cy, spread, a } = cloud(all);
          return (
            <g key={key} className="g-fade" style={{ opacity: a }}>
              <ellipse cx={cx} cy={cy} rx={spread * 1.9} ry={spread * 1.5} fill={halo(stars[ids[0]].c)} opacity={0.34} />
              {ids.filter((i) => !gone(i)).map((i) => (
                <circle key={i} cx={P[i].x} cy={P[i].y} r={stars[i].r * 14 * P[i].s} fill={halo(stars[i].c)} opacity={0.2} />
              ))}
            </g>
          );
        })}
        {!gl && stars.some((s) => s.goal) && (
          <circle cx={P[stars.length - 1].x} cy={P[stars.length - 1].y} r={150} fill={halo(GOLD)} opacity={0.4} />
        )}
      </g>

      <g aria-hidden>
        {!gl && graph.edges.map((e, i) => {
          const { on, depth, goalEdge, w, a } = look(e);
          return (
            <g key={i}>
            <path
              d={arc(P[e.a], P[e.b])}
              fill="none"
              className={goalEdge ? "g-fade" : "g-fade g-draw"}
              pathLength={goalEdge ? undefined : 1}
              stroke={`url(#${uid}e${i})`}
              strokeWidth={w}
              strokeLinecap="round"
              strokeDasharray={goalEdge ? "1 5" : undefined}
              style={{
                opacity: a,
                animationDelay: goalEdge ? undefined : `calc(var(--g-in, 0s) + ${(0.7 + (i % 24) * 0.05).toFixed(2)}s)`,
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
                style={{ opacity: (on ? 0.95 : 0.35 + (e.w / maxW) * 0.45) * (q ? 0.4 : 1), animationDelay: `${(-(i * 0.37) % 4).toFixed(2)}s, calc(var(--g-in, 0s) + 2s)`, animationDuration: `${2.6 + (i % 5) * 0.5}s, 0.8s` }}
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
          const r = s.r * p.s * plump;
          const big = s.goal || s.r > 6;
          return (
            <g
              key={s.word}
              data-word={s.word}
              transform={`translate(${p.x} ${p.y})`}
              className="g-fade"
              style={{
                cursor: onSelect ? "pointer" : undefined,
                opacity: alpha(i),
                pointerEvents: gone(i) ? "none" : undefined,
              }}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onClick={interactive ? undefined : () => pick(s.word)}
            >
              <g className="g-pop" style={{ animationDelay: `calc(var(--g-in, 0s) + ${(0.15 + (i % 30) * 0.045).toFixed(2)}s)` }}>
              {!gl && <circle r={r * 7} fill={halo(s.c)} opacity={0.75} />}
              {!gl && big && <circle r={r * 1.6} fill="none" stroke={s.c} strokeWidth={1.2} className="g-pulse" style={{ animationDelay: `${(i % 7) * 0.4}s` }} />}
              {!gl && big && (
                <g className="g-flare" fill={`url(#${uid}ray)`} style={{ animationDelay: `${(i % 5) * 0.7}s` }}>
                  <ellipse rx={r * 9} ry={r * 0.22} />
                  <ellipse rx={r * 0.22} ry={r * 7} />
                  {s.goal && <ellipse rx={r * 5} ry={r * 0.18} transform="rotate(45)" />}
                  {s.goal && <ellipse rx={r * 5} ry={r * 0.18} transform="rotate(-45)" />}
                </g>
              )}
              <circle r={gl ? Math.round(Math.max(12, r * 1.2)) : r} fill={s.c} fillOpacity={gl ? 0 : 1} data-core="" />
              {!gl && <circle r={r * 1.5} fill={`url(#${uid}ray)`} />}
              {hover === i && !compact && <circle r={r + 4} fill="none" stroke="#fff" strokeWidth={1.4} className="g-ripple" />}
              </g>
              {fresh?.has(s.word) && !gone(i) && <circle r={r + 4} fill="none" stroke={s.c} strokeWidth={2} className="g-born" />}
              {hits.includes(i) && <circle r={r + 6} fill="none" stroke="#fff" strokeWidth={1.5} />}
              {s.lonely && <circle r={r + 5} fill="none" stroke="#fff" strokeOpacity={0.55} strokeDasharray="2 3" />}
              {selected === s.word && (
                <circle r={r + 7} fill="none" stroke="#fff" strokeWidth={1.3} strokeDasharray="3 3" className="g-spin" />
              )}
              {!(narrow && s.r < 4.6 && !s.goal && !near.has(i)) && <text
                y={half(r + (compact ? 11 : gl ? 22 : 15) * p.s * ls)}
                className="g-label"
                textAnchor="middle"
                fontSize={half(((compact ? 9 : 11) + Math.sqrt(s.r) * (compact ? 2 : 2.8)) * p.s * ls)}
                fontWeight={s.r > 5 ? 700 : 500}
                fill={s.goal ? GOLD : "#fff"}
                fillOpacity={s.r > 5 ? 0.95 : 0.75}
                style={{ fontFamily: FONT, paintOrder: "stroke", letterSpacing: "-0.01em", animationDelay: `calc(var(--g-in, 0s) + ${(0.35 + (i % 30) * 0.045).toFixed(2)}s)` }}
                stroke="#05051a"
                strokeWidth={3}
                strokeOpacity={0.85}
              >
                {s.goal ? `진로: ${s.word}` : s.word}
              </text>}
            </g>
          );
        })}
      </g>

      {/* 별을 고르면: 초신성 */}
      {view && novaAt >= 0 && (
        <g key={nova} aria-hidden pointerEvents="none" transform={`translate(${P[novaAt].x} ${P[novaAt].y})`}>
          <circle r={90} fill={`url(#${uid}ray)`} className="g-flash" />
          {[0, 1, 2].map((k) => (
            <circle key={k} r={30} fill="none" stroke={k ? stars[novaAt].c : "#fff"} strokeWidth={2 - k * 0.5} className="g-nova" style={{ animationDelay: `${k * 0.13}s` }} />
          ))}
        </g>
      )}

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
