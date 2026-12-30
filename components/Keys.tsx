"use client";

import { useEffect, useRef } from "react";

/** Ctrl+/ (맥은 Cmd+/) 로 여는 단축키 표 */
const KEYS: [string, string][] = [
  ["Ctrl+K", "찾기"],
  ["Ctrl+B", "메뉴 접기"],
  ["Ctrl+\\", "옆 칸"],
  ["Ctrl+/", "단축키"],
  ["Esc", "닫기"],
  ["Enter", "보내기"],
  ["Shift+Enter", "줄바꿈"],
];

export default function Keys() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const mac = /Mac|iPhone|iPad/.test(navigator.platform);
    ref.current?.querySelectorAll("kbd").forEach((k) => {
      if (mac) k.textContent = k.textContent!.replace("Ctrl+", "⌘");
    });
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key !== "/" || e.isComposing) return;
      e.preventDefault();
      const d = ref.current;
      if (!d) return;
      if (d.open) d.close();
      else d.showModal();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return (
    <dialog ref={ref} className="ui-keys" aria-labelledby="keys-title" onClick={(e) => e.target === ref.current && ref.current.close()}>
      <h2 id="keys-title">단축키</h2>
      <dl>
        {KEYS.map(([k, what]) => (
          <div key={k}>
            <dt>{what}</dt>
            <dd>
              <kbd>{k}</kbd>
            </dd>
          </div>
        ))}
      </dl>
      <form method="dialog">
        <button className="btn-sm">닫기</button>
      </form>
    </dialog>
  );
}
