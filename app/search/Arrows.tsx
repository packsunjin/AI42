"use client";

import { useEffect } from "react";

/** 찾기 화면: 입력칸에서 아래 화살표로 첫 결과, 결과끼리 위아래, 맨 위에서 위로 가면 입력칸 */
export default function Arrows() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
      const input = document.querySelector<HTMLInputElement>("main .acc-search input");
      const rows = [...document.querySelectorAll<HTMLAnchorElement>("main .search-group a.ui-row")];
      const at = rows.indexOf(document.activeElement as HTMLAnchorElement);
      if (document.activeElement !== input && at < 0) return;
      const next = e.key === "ArrowDown" ? (at < 0 ? 0 : Math.min(at + 1, rows.length - 1)) : at - 1;
      const el = next < 0 ? input : rows[next];
      if (!el) return;
      e.preventDefault();
      el.focus();
      el.scrollIntoView({ block: "nearest" });
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
  return null;
}
