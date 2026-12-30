"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** 눌렀을 때만 위에 뜨는 칸 (문서 화면의 ⋯). 아래 화면을 밀지 않고, 바깥을 누르거나 Esc 를 누르면 닫힌다.
    icon 을 주면 그림만 보이고 이름은 마우스를 올리거나 읽어 줄 때 */
export default function Menu({ className, label, icon, children }: { className: string; label: string; icon?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const out = (e: PointerEvent) => {
      const d = ref.current;
      if (d?.open && !d.contains(e.target as Node)) d.open = false;
    };
    const esc = (e: KeyboardEvent) => {
      const d = ref.current;
      if (!d?.open || e.key !== "Escape") return;
      d.open = false;
      d.querySelector("summary")?.focus();
    };
    addEventListener("pointerdown", out);
    addEventListener("keydown", esc);
    return () => {
      removeEventListener("pointerdown", out);
      removeEventListener("keydown", esc);
    };
  }, []);
  return (
    <details ref={ref} className={className}>
      <summary data-tip={icon ? label : undefined}>
        {icon}
        {icon ? <span className="sr-only">{label}</span> : label}
      </summary>
      <div className="menu-box">{children}</div>
    </details>
  );
}
