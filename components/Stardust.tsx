"use client";

import { useEffect, useRef } from "react";

/** 커서를 따라 흩날리는 별가루 + 페이지를 옮길 때 워프 */
export default function Stardust() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || navigator.webdriver) return;
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const fit = () => {
      cv.width = innerWidth * dpr;
      cv.height = innerHeight * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    addEventListener("resize", fit);
    type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; s: number; c: string };
    const ps: P[] = [];
    const cols = ["255,255,255", "200,213,255", "157,180,255", "190,160,255", "255,170,210"];
    let raf = 0, px = -1, py = -1, last = 0;
    const spawn = (x: number, y: number, n: number, speed: number) => {
      if (document.documentElement.classList.contains("calm")) return; // 느린 기기면 뿌리지 않는다 (Calm.tsx)
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = Math.random() * speed;
        ps.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.15, life: 0, max: 40 + Math.random() * 40, s: 0.6 + Math.random() * 1.8, c: cols[(Math.random() * cols.length) | 0] });
      }
      if (ps.length > 400) ps.splice(0, ps.length - 400);
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const d = px < 0 ? 0 : Math.hypot(e.clientX - px, e.clientY - py);
      px = e.clientX;
      py = e.clientY;
      // 글을 읽고 쓰는 자리에서는 글자를 가리지 않는다
      if ((e.target as Element | null)?.closest?.("textarea, input, table, .card, .paper, .try, [data-slot=card]")) return;
      spawn(px, py, Math.min(6, 1 + (d / 8) | 0), 0.8);
    };
    // 글 칸을 누를 때(폰에서 커서를 옮길 때마다)는 터뜨리지 않는다
    const onDown = (e: PointerEvent) => (e.target as Element | null)?.closest?.("textarea, input, select, [contenteditable=true]") || spawn(e.clientX, e.clientY, 30, 3.2);
    const tick = (now: number) => {
      // 느린 기기에서도 1초 남짓이면 끝나게: 장 수가 아니라 흐른 시간만큼 움직인다
      const k0 = last && now - last < 500 ? (now - last) / 16.7 : 1;
      last = now;
      g.clearRect(0, 0, innerWidth, innerHeight);
      g.globalCompositeOperation = "lighter";
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.life += k0;
        p.x += p.vx * k0;
        p.y += p.vy * k0;
        p.vx *= 0.96 ** k0;
        p.vy = p.vy * 0.96 ** k0 + 0.012 * k0;
        const k = 1 - p.life / p.max;
        if (k <= 0) {
          ps.splice(i, 1);
          continue;
        }
        const r = p.s * (0.5 + k);
        const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 5);
        gr.addColorStop(0, `rgba(${p.c},${0.9 * k})`);
        gr.addColorStop(0.25, `rgba(${p.c},${0.35 * k})`);
        gr.addColorStop(1, `rgba(${p.c},0)`);
        g.fillStyle = gr;
        g.fillRect(p.x - r * 5, p.y - r * 5, r * 10, r * 10);
      }
      raf = ps.length ? requestAnimationFrame(tick) : 0;
      if (!raf) (g.clearRect(0, 0, innerWidth, innerHeight), (last = 0));
    };
    // 다른 화면으로 갈 때: 별이 쏟아지는 워프
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target === "_blank") return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || (u.pathname === location.pathname && u.hash)) return;
      const w = document.createElement("div");
      w.className = "warp";
      w.style.setProperty("--wx", `${e.clientX || innerWidth / 2}px`);
      w.style.setProperty("--wy", `${e.clientY || innerHeight / 2}px`);
      document.body.append(w);
      w.animate(
        [
          { opacity: 0, transform: "scale(0.4)" },
          { opacity: 1, offset: 0.25 },
          { opacity: 0, transform: "scale(2.6)" },
        ],
        { duration: 750, easing: "cubic-bezier(.3,.6,.2,1)" },
      ).onfinish = () => w.remove();
    };
    addEventListener("pointermove", onMove, { passive: true });
    addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("click", onClick, true);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", fit);
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerdown", onDown);
      document.removeEventListener("click", onClick, true);
    };
  }, []);
  return <canvas ref={ref} className="stardust" aria-hidden />;
}
