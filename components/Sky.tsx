"use client";

import { useEffect } from "react";

/** 마우스를 따라 밀리는 정도 (px): 먼 별, 가까운 별, 제목 뒤 별자리 */
const DRIFT: [string, number, number][] = [[".sky-far", -14, -14], [".sky-near", -40, -40], [".head-sky", 24, 16]];

/** 하늘을 살아 있게: 마우스를 따라 별이 깊이마다 다르게 움직이고, 가끔 별똥별이 지나가고, 카드에 손을 대면 그 자리가 빛난다 */
export default function Sky() {
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = document.documentElement;
    let raf = 0;
    let tx = 0, ty = 0, x = 0, y = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return; // 손가락으로 끌 때(스크롤)는 따라가지 않는다
      tx = e.clientX / innerWidth - 0.5;
      ty = e.clientY / innerHeight - 0.5;
      if (!raf && !still && !root.classList.contains("calm")) raf = requestAnimationFrame(tick);
      const card = (e.target as Element | null)?.closest?.(".card, .paper") as HTMLElement | null;
      if (card) {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--px", `${e.clientX - r.left}px`);
        card.style.setProperty("--py", `${e.clientY - r.top}px`);
      }
    };
    const tick = () => {
      x += (tx - x) * 0.06;
      y += (ty - y) * 0.06;
      // 움직이는 것에만 바로 넣는다 (<html>에 변수로 두면 화면의 모든 요소를 다시 계산해서 느린 폰에서 글자가 밀린다)
      for (const [sel, kx, ky] of DRIFT)
        for (const el of document.querySelectorAll<HTMLElement>(sel)) el.style.translate = `${(x * kx).toFixed(1)}px ${(y * ky).toFixed(1)}px`;
      // 다 따라오면 멈춘다 (가만히 있을 때는 아무 계산도 안 함)
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(tick) : 0;
    };
    addEventListener("pointermove", move, { passive: true });

    let timer = 0;
    const shoot = () => {
      if (!document.hidden && !root.classList.contains("calm")) {
        const s = document.createElement("i");
        s.className = "shoot";
        const left = Math.random() * innerWidth * 0.7;
        const top = Math.random() * innerHeight * 0.45;
        const len = 120 + Math.random() * 160;
        s.style.cssText = `left:${left}px;top:${top}px;width:${len}px`;
        document.body.append(s);
        const d = 360 + Math.random() * 360;
        s.animate(
          [
            { transform: "rotate(18deg) translateX(0)", opacity: 0 },
            { opacity: 1, offset: 0.15 },
            { transform: `rotate(18deg) translateX(${d}px)`, opacity: 0 },
          ],
          { duration: 900 + Math.random() * 500, easing: "cubic-bezier(.3,.6,.4,1)" },
        ).onfinish = () => s.remove();
      }
      timer = window.setTimeout(shoot, 3500 + Math.random() * 6000);
    };
    if (!still) timer = window.setTimeout(shoot, 1800);
    return () => {
      removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div className="sky-layers" aria-hidden>
      <i className="sky-far" />
      <i className="sky-near" />
    </div>
  );
}
