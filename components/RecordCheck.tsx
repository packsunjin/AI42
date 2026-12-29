"use client";
/* 생기부 칸 점검 (편집기 점검 탭): 한도, 못 쓰는 말, 문장 끝 */
import { useMemo, useState } from "react";
import type { Flag } from "@/lib/neis";
import { AREAS, checkArea } from "@/lib/record";
import "@/app/styles/record.css";

export default function RecordCheck({
  text,
  area: start = "subject",
  onPick,
}: {
  text: string;
  area?: string;
  onPick?: (f: Flag) => void; // 누르면 그 자리를 고른다
}) {
  const [area, setArea] = useState(start);
  const r = useMemo(() => checkArea(text, area), [text, area]);
  const list = [...r.banned, ...r.style].sort((a, b) => a.start - b.start);
  return (
    <section className="record-check" aria-label="생기부 점검">
      <h3>생기부 점검</h3>
      <label>
        칸{" "}
        <select value={area} onChange={(e) => setArea(e.target.value)}>
          {AREAS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label} {a.chars}자
            </option>
          ))}
        </select>
      </label>
      <p>
        {r.bytes.toLocaleString()} / {r.limit.toLocaleString()}바이트
        {r.over > 0 && <strong> {r.over.toLocaleString()}바이트 넘음</strong>}
      </p>
      {list.length === 0 ? (
        <p>고칠 곳 없음</p>
      ) : (
        <ul>
          {list.map((f) => (
            <li key={`${f.start}-${f.why}`}>
              <button type="button" onClick={() => onPick?.(f)}>
                {f.text}
              </button>{" "}
              {f.why}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
