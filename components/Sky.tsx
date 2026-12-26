"use client";

import { useEffect } from "react";

/**
 * 마우스를 따라: 제목 뒤 별자리가 조금 밀리고, 카드에 손을 대면 그 자리가 빛난다.
 * (화면 전체 뒤에 깔던 별·성운·별똥별은 뺐다)
 */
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
      for (const el of document.querySelectorAll<HTMLElement>(".head-sky")) el.style.translate = `${(x * 24).toFixed(1)}px ${(y * 16).toFixed(1)}px`;
      // 다 따라오면 멈춘다 (가만히 있을 때는 아무 계산도 안 함)
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(tick) : 0;
    };
    addEventListener("pointermove", move, { passive: true });
    return () => {
      removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
