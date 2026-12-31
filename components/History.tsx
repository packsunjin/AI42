"use client";

import { useEffect, useState } from "react";
import { diffWordsWithSpace } from "diff";
import Avatar from "./Avatar";
import Sheet from "./Sheet";
import Time from "./Time";
import { toast } from "./Toast";

type Step = { id: string; at: string; name: string | null; chars: number; text: string; label: string };

/** 한 칸의 고친 기록. 고르면 그때 글과 지금 글이 어떻게 다른지 보이고, 그때로 되돌릴 수 있다 */
export default function History({ docId, cell, readOnly, onClose }: { docId: number; cell: string; readOnly?: boolean; onClose: () => void }) {
  const [data, setData] = useState<{ steps: Step[]; now: string | null } | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const r = await fetch(`/api/docs/${docId}/history?cell=${encodeURIComponent(cell)}`).catch(() => null);
    if (r?.ok) setData(await r.json());
    else setData({ steps: [], now: null });
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, cell]);

  const steps = data?.steps ?? [];
  const now = data?.now ?? "";
  const same = (t: string) => t.trimEnd() === now.trimEnd();
  const sel = steps.find((s) => s.id === pick) ?? steps.find((s) => !same(s.text)) ?? steps[0];
  const parts = sel && !same(sel.text) ? diffWordsWithSpace(sel.text, now) : [];

  async function restore() {
    if (!sel) return;
    setBusy(true);
    const r = await fetch(`/api/docs/${docId}/history`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cell, id: sel.id }),
    }).catch(() => null);
    setBusy(false);
    setSure(false);
    if (!r?.ok) return toast((await r?.json().catch(() => null))?.error ?? "인터넷이 끊겼어요.", "error");
    toast(`${cell} 칸을 되돌렸어요`);
    onClose();
  }

  return (
    <Sheet title={`${cell} 고친 기록`} onClose={onClose} wide>
      {!data ? (
        <p className="ui-empty">불러오는 중…</p>
      ) : steps.length < 2 && (!steps[0] || same(steps[0].text)) ? (
        <p className="ui-empty">아직 고친 기록이 없어요.</p>
      ) : (
        <div className="cell-history">
          <ol className="ui-list cell-steps" aria-label="고친 때">
            {steps.map((s, i) => (
              <li key={s.id}>
                <button type="button" className="ui-row cell-step" aria-current={s.id === sel?.id || undefined} onClick={() => (setPick(s.id), setSure(false))}>
                  {s.name ? <Avatar name={s.name} /> : <span className="avatar" aria-hidden />}
                  <span className="ui-row-main">
                    <span className="ui-row-title">
                      <Time value={s.at} />
                    </span>
                    <span className="ui-row-meta">
                      {s.name ?? "모둠원"}, {s.chars}자
                    </span>
                  </span>
                  {i === 0 && same(s.text) ? <span className="ui-pill">지금</span> : s.label && <span className="ui-pill badge">{s.label}</span>}
                </button>
              </li>
            ))}
          </ol>
          {sel && (
            <div className="cell-view">
              <div className="history-text cell-text">
                {parts.length
                  ? parts.map((p, i) => (p.added ? <ins key={i}>{p.value}</ins> : p.removed ? <del key={i}>{p.value}</del> : <span key={i}>{p.value}</span>))
                  : sel.text || "(빈 칸)"}
              </div>
              {!readOnly && !same(sel.text) && (
                <p className="claim-ask-btns">
                  {sure ? (
                    <>
                      <span className="ui-meta">지금 글도 기록에 남아요.</span>
                      <button type="button" className="btn-sm btn-ghost" onClick={() => setSure(false)}>
                        그만
                      </button>
                      <button type="button" className="btn-sm btn-primary" disabled={busy} onClick={restore}>
                        되돌리기
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn-sm btn-primary" onClick={() => setSure(true)}>
                      이때로 되돌리기
                    </button>
                  )}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
