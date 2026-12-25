"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** 이 탭에서 느린 기기로 본 적이 있으면 페이지가 그려지기 전에 꾸밈 움직임을 꺼 둔다 (app/layout.tsx 머리에 넣는 글) */
export const CALM_FIRST = `try{if(sessionStorage.getItem("geuljari-calm")||navigator.deviceMemory<=2||(navigator.connection||{}).saveData)document.documentElement.classList.add("calm","still")}catch(e){}`;

/** 느린 폰: 화면을 1초에 15장도 못 그리는 게 2초 이어지면, 끝없이 움직이는 꾸밈(성운, 카드 테두리 빛, 별 반짝임, 도는 별자리)을 멈춘다.
 *  글을 칠 때 화면이 밀리지 않게 하려는 것. 페이지를 옮길 때마다 처음 10초 동안만 잰다. */
export default function Calm() {
  const path = usePathname();
  useEffect(() => {
    const root = document.documentElement;
    // 자동 시험 브라우저는 재지 않는다 (성운, 별가루처럼 늘 같게 돌도록)
    if (navigator.webdriver || root.classList.contains("calm") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, from = 0;
    const seen: number[] = [];
    const reset = () => ((from = 0), (seen.length = 0)); // 다른 탭에 가 있던 동안은 세지 않는다
    const tick = (now: number) => {
      if (root.classList.contains("in-space")) reset(); // 직접 연 키워드 우주는 무거운 게 당연하니 재지 않는다
      from ||= now;
      seen.push(now);
      while (seen[0] < now - 2000) seen.shift();
      if (now - from >= 2000 && seen.length < 30) {
        root.classList.add("calm", "still");
        try { sessionStorage.setItem("geuljari-calm", "1"); } catch {}
      } else if (now - from < 10000) raf = requestAnimationFrame(tick);
    };
    const t = setTimeout(() => (raf = requestAnimationFrame(tick)), 1000);
    document.addEventListener("visibilitychange", reset);
    return () => (clearTimeout(t), cancelAnimationFrame(raf), document.removeEventListener("visibilitychange", reset));
  }, [path]);
  return null;
}
