"use client";

import { useEffect, useRef, useState } from "react";

/** 그림만 있는 단추에 마우스를 올리거나 키보드로 가면 0.4초 뒤 이름이 뜬다.
    <button data-tip="메뉴 접기" data-key="Ctrl+B">. 왼쪽 줄 단추는 줄을 접었을 때만 (펴 있으면 이름이 보이니까) */
type Tip = { text: string; key?: string; x: number; y: number; up: boolean; side: boolean };

export default function Tips() {
  const [tip, setTip] = useState<Tip | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    let at: HTMLElement | null = null;
    const hide = () => {
      clearTimeout(wait.current);
      at = null;
      setTip(null);
    };
    const show = (el: HTMLElement) => {
      if (at === el) return;
      hide();
      if (el.closest(".app-side") && !el.matches(".app-fold") && document.documentElement.dataset.side !== "fold") return;
      at = el;
      wait.current = setTimeout(() => {
        if (!el.isConnected || !el.dataset.tip) return;
        const r = el.getBoundingClientRect();
        const up = r.bottom + 40 > innerHeight;
        const side = !!el.closest(".app-side") && !el.matches(".app-fold");
        setTip({
          text: el.dataset.tip,
          key: el.dataset.key,
          x: side ? r.right + 8 : r.left + r.width / 2,
          y: side ? r.top + r.height / 2 : up ? r.top - 6 : r.bottom + 6,
          up: !side && up,
          side,
        });
      }, 400);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = (e.target as Element).closest?.<HTMLElement>("[data-tip]");
      if (el) show(el);
      else if (at) hide();
    };
    const focus = (e: FocusEvent) => {
      const el = (e.target as Element).closest?.<HTMLElement>("[data-tip]");
      if (el && el.matches(":focus-visible")) show(el);
      else hide();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && hide();
    addEventListener("pointerover", over);
    addEventListener("focusin", focus);
    addEventListener("pointerdown", hide);
    addEventListener("keydown", esc);
    addEventListener("scroll", hide, true);
    return () => {
      hide();
      removeEventListener("pointerover", over);
      removeEventListener("focusin", focus);
      removeEventListener("pointerdown", hide);
      removeEventListener("keydown", esc);
      removeEventListener("scroll", hide, true);
    };
  }, []);
  if (!tip) return null;
  return (
    <div
      className={tip.side ? "ui-tip is-side" : tip.up ? "ui-tip is-up" : "ui-tip"}
      style={{ left: tip.x, top: tip.y }}
      aria-hidden
    >
      {tip.text}
      {tip.key && <kbd>{tip.key}</kbd>}
    </div>
  );
}
