"use client";
import { useEffect, useState } from "react";
import { srcLine, type Origin } from "@/lib/origin";
import "@/app/styles/origin.css";

/** 편집기에서 고른 글(quote)에 걸친 문장의 근거 */
export default function OriginNote({ docId, quote }: { docId: number; quote: string }) {
  const [got, setGot] = useState<{ q: string; origins: Origin[] | null } | null>(null);
  const q = quote.trim();
  useEffect(() => {
    if (!q) return;
    let live = true;
    const t = setTimeout(() => {
      fetch(`/docs/${docId}/origin/json?q=${encodeURIComponent(q.slice(0, 1500))}`)
        .then((r) => (r.ok ? r.json() : { origins: null }))
        .then((j) => live && setGot({ q, origins: j.origins }))
        .catch(() => live && setGot({ q, origins: null }));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [docId, q]);

  const origins = got?.q === q ? got.origins : undefined;
  return (
    <div className="origin-note">
      {!q ? (
        <p className="ui-empty">문장을 고르세요.</p>
      ) : origins === undefined ? (
        <p className="ui-empty">…</p>
      ) : origins === null ? (
        <p className="ui-empty">못 불러왔어요.</p>
      ) : origins.length === 0 ? (
        <p className="ui-empty">없어요.</p>
      ) : (
        <ul className="ui-list">
          {origins.map((o) => (
            <li key={o.from} className="ui-row">
              <div className="ui-row-main">
                <span className="ui-row-title">{o.text}</span>
                <ul className="origin-src">
                  {o.src.map((s, j) => (
                    <li key={j} className="ui-row-meta">{srcLine(s)}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ul>
      )}
      <a href={`/docs/${docId}/origin`}>전체 근거</a>
    </div>
  );
}
