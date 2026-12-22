"use client";

import { useEffect } from "react";
import { MEMBER_COLORS } from "./Avatar";

/** 할 일을 끝내면 그 자리에서 모둠원 색 별이 터진다 */
export default function Burst() {
  useEffect(() => {
    const on = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.("button.check-btn");
      if (!b || !/끝내기/.test(b.getAttribute("aria-label") ?? "")) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const r = b.getBoundingClientRect();
      const x = e.clientX || r.left + r.width / 2;
      const y = e.clientY || r.top + r.height / 2;
      const colors = [...MEMBER_COLORS.slice(0, 4), "#ffe45e"];
      const ring = document.createElement("i");
      ring.className = "burst-ring";
      ring.style.cssText = `left:${x}px;top:${y}px`;
      document.body.append(ring);
      ring.animate([{ transform: "translate(-50%,-50%) scale(0.2)", opacity: 1 }, { transform: "translate(-50%,-50%) scale(3.2)", opacity: 0 }], {
        duration: 650,
        easing: "cubic-bezier(.2,.7,.3,1)",
      }).onfinish = () => ring.remove();
      for (let i = 0; i < 34; i++) {
        const p = document.createElement("i");
        p.className = i % 3 ? "burst-dot" : "burst-star";
        const c = colors[i % colors.length];
        p.style.cssText = `left:${x}px;top:${y}px;--c:${c}`;
        document.body.append(p);
        const a = (i / 34) * Math.PI * 2 + Math.random() * 0.4;
        const d = 60 + Math.random() * 110;
        p.animate(
          [
            { transform: "translate(-50%,-50%) scale(1) rotate(0deg)", opacity: 1 },
            { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d + 18}px)) scale(0.2) rotate(${180 + Math.random() * 180}deg)`, opacity: 0 },
          ],
          { duration: 650 + Math.random() * 450, easing: "cubic-bezier(.15,.7,.3,1)" },
        ).onfinish = () => p.remove();
      }
    };
    document.addEventListener("click", on, true);
    return () => document.removeEventListener("click", on, true);
  }, []);
  return null;
}
