"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";

/** 왼쪽 줄 모둠 줄의 ⋯: 마우스를 올리면 보이고, 누르면 작은 메뉴 */
export default function TeamRowMenu({ id, name }: { id: number; name: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const out = (e: PointerEvent) => !box.current?.parentElement?.contains(e.target as Node) && setOpen(false);
    addEventListener("pointerdown", out);
    return () => removeEventListener("pointerdown", out);
  }, [open]);

  const key = (e: React.KeyboardEvent) => {
    const all = [...(box.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      all[(to + all.length) % all.length]?.focus();
    } else if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") e.preventDefault();
      setOpen(false);
      btn.current?.focus();
    }
  };

  const items: [string, string][] = [
    ["열기", `/teams/${id}`],
    ["관리", `/teams/${id}/manage`],
    ["나가기", `/teams/${id}/manage#leave`],
  ];
  return (
    <>
      <button
        ref={btn}
        type="button"
        className="app-team-more"
        aria-label={`${name} 메뉴`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => e.key === "ArrowDown" && (e.preventDefault(), setOpen(true))}
      >
        <MoreHorizontal size={16} aria-hidden />
      </button>
      {open && (
        <div ref={box} role="menu" aria-label={name} className="app-team-menu" onKeyDown={key}>
          {items.map(([label, href]) => (
            <Link key={label} href={href} role="menuitem" tabIndex={-1} onClick={() => setOpen(false)}>
              {label}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
