"use client";

import { useEffect, useState } from "react";
import Sheet from "./Sheet";
import { toast } from "./Toast";
import type { FollowUps } from "@/lib/followUp";

/** 후속 탐구 잇기. menu = 문서 ⋯ 안의 단추(누르면 창), panel = 완성본 아래 칸 */
export default function FollowUp({ docId, mode }: { docId: number; mode: "menu" | "panel" }) {
  const [open, setOpen] = useState(mode === "panel");
  if (mode === "panel")
    return (
      <section className="ui-sheet follow-up no-print" aria-label="후속 탐구 잇기">
        <div className="ui-sheet-head">
          <h2>후속 탐구 잇기</h2>
        </div>
        <Ideas docId={docId} />
      </section>
    );
  return (
    <>
      <button type="button" className="menu-link" onClick={() => setOpen(true)}>
        후속 탐구 잇기
      </button>
      {open && (
        <Sheet title="후속 탐구 잇기" onClose={() => setOpen(false)}>
          <Ideas docId={docId} />
        </Sheet>
      )}
    </>
  );
}

function Ideas({ docId }: { docId: number }) {
  const [data, setData] = useState<FollowUps | null>(null);
  const [busy, setBusy] = useState(-1);
  useEffect(() => {
    fetch(`/api/docs/${docId}/followup`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => setData(null));
  }, [docId]);

  const make = async (i: number) => {
    setBusy(i);
    const r = await fetch(`/api/docs/${docId}/followup`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ i }) }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (r?.ok && j?.id) {
      location.href = `/docs/${j.id}`;
      return;
    }
    setBusy(-1);
    toast(j?.error ?? "만들지 못했어요. 다시 해 주세요.", "error");
  };

  if (!data) return <p className="ui-meta">주제를 고르는 중…</p>;
  if (!data.ideas.length) return <p className="ui-empty">한계와 더 해 볼 것 칸을 채우면 이어 갈 주제가 나와요</p>;
  return (
    <>
      {data.prev.result && <p className="ui-meta follow-result">알아낸 것: {data.prev.result}</p>}
      <ul className="ui-list follow-list">
        {data.ideas.map((x, i) => (
          <li key={x.title} className="ui-row">
            <span className="ui-row-main">
              <span className="ui-row-title">
                <span className="ui-pill">{x.kind}</span> {x.title}
              </span>
              <span className="ui-row-meta">{x.why}</span>
            </span>
            <button type="button" className={i ? "btn-sm" : "btn-sm btn-primary"} disabled={busy >= 0} onClick={() => make(i)}>
              {busy === i ? "만드는 중…" : "이어서 보고서 만들기"}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
