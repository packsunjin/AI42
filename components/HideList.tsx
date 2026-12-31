"use client";

import { useMemo, useState } from "react";
import { hideCount, hideParts, type Hide, type Person } from "@/lib/hide";

/** 다른 AI에 보낼 조각들을 가린다. off: 학생이 되돌린 것 */
export function useHidden(parts: string[], names: Person[]) {
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const key = JSON.stringify(parts);
  const who = JSON.stringify(names);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const r = useMemo(() => hideParts(parts, names, off), [key, who, off]);
  const flip = (k: string) => setOff((o) => {
    const n = new Set(o);
    if (!n.delete(k)) n.add(k);
    return n;
  });
  return { ...r, off, flip };
}

/** "가린 것: 이름 3개, 번호 1개" 와 하나씩 되돌리기 */
export default function HideList({ hides, off, flip }: { hides: Hide[]; off: ReadonlySet<string>; flip: (key: string) => void }) {
  if (!hides.length) return <small className="hide-note">가릴 이름이나 번호가 없어요</small>;
  const count = hideCount(hides, off);
  return (
    <details className="hide-note">
      <summary>가린 것: {count || "없음"}</summary>
      <ul className="ui-list">
        {hides.map((h) => (
          <li key={h.key}>
            <label className="tick">
              <input type="checkbox" checked={!off.has(h.key)} onChange={() => flip(h.key)} />
              <span>{h.what}</span> <b>{h.as}</b> <small>{h.n}곳</small>
            </label>
          </li>
        ))}
      </ul>
    </details>
  );
}
