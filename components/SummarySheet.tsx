"use client";

import { useEffect, useState } from "react";
import { countText } from "@/lib/neis";
import { fileName, saveFile } from "@/lib/saveFile";
import { toast } from "./Toast";

type Slot = { id: string; name: string; ask: string };
const LIMITS = [
  { label: "500자 (1500바이트)", bytes: 1500 },
  { label: "300자 (900바이트)", bytes: 900 },
  { label: "1000자 (3000바이트)", bytes: 3000 },
  { label: "한도 없음", bytes: 0 },
];

/** 칸마다 고칠 수 있는 활동 요약. 고친 글은 이 기기에 남는다 */
export default function SummarySheet({ docId, title, name, slots, start }: { docId: number; title: string; name: string; slots: Slot[]; start: Record<string, string> }) {
  const key = `summary:${docId}`;
  const [v, setV] = useState(start);
  const [limit, setLimit] = useState(1500);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (saved?.v) setV({ ...start, ...saved.v });
      if (typeof saved?.limit === "number") setLimit(saved.limit);
    } catch {}
  }, [key, start]);
  const put = (next: Record<string, string>, l = limit) => {
    setV(next);
    try {
      localStorage.setItem(key, JSON.stringify({ v: next, limit: l }));
    } catch {}
  };
  const text = slots
    .map((s) => (v[s.id] ?? "").trim())
    .filter(Boolean)
    .join(" ");
  const { chars, bytes } = countText(text);
  const over = limit > 0 && bytes > limit;
  const file = [`[활동 요약] ${title} ${name}`, "", ...slots.map((s) => `${s.name}: ${(v[s.id] ?? "").trim()}`), "", text].join("\n");
  return (
    <section className="ui-sheet summary">
      {slots.map((s) => (
        <p key={s.id}>
          <label>
            <strong>{s.name}</strong>
            {!(v[s.id] ?? "").trim() && <span className="summary-ask"> {s.ask}</span>}
            <br />
            <textarea name={s.id} rows={3} style={{ width: "100%" }} value={v[s.id] ?? ""} placeholder={s.ask} onChange={(e) => put({ ...v, [s.id]: e.target.value })} />
          </label>
        </p>
      ))}
      <p>
        <label>
          한도{" "}
          <select
            aria-label="한도"
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              put(v, Number(e.target.value));
            }}
          >
            {LIMITS.map((l) => (
              <option key={l.bytes} value={l.bytes}>
                {l.label}
              </option>
            ))}
          </select>
        </label>{" "}
        <output className="summary-count" data-over={over || undefined}>
          {chars}자 {bytes}
          {limit ? `/${limit}` : ""}바이트{over ? ` (${bytes - limit}바이트 넘어요)` : ""}
        </output>
      </p>
      <p className="row">
        <button
          type="button"
          className="btn-sm"
          disabled={!text}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              toast("복사했어요");
            } catch {
              toast("복사하지 못했어요", "error");
            }
          }}
        >
          복사
        </button>{" "}
        <button
          type="button"
          className="btn-sm"
          disabled={!text}
          onClick={() => saveFile(new Blob([file], { type: "text/plain;charset=utf-8" }), fileName(`활동 요약 ${title}`, "txt")).catch((e) => toast(String(e.message ?? e), "error"))}
        >
          .txt 받기
        </button>{" "}
        <button type="button" className="btn-sm" onClick={() => (localStorage.removeItem(key), setV(start))}>
          처음대로
        </button>
      </p>
    </section>
  );
}
