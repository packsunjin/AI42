"use client";

import { useEffect, useRef, useState } from "react";
import { diffWordsWithSpace } from "diff";
import Sheet from "./Sheet";
import Time from "./Time";
import { toast } from "./Toast";
import { listen, streamUrl } from "@/lib/stream";
import type { FbItem, FbState, FbSummary } from "@/lib/feedbackTrackTypes";
import "./FeedbackTrack.css";

const PILL: Record<FbState, [string, string]> = {
  open: ["아직", "ui-pill is-hl"],
  auto: ["고쳐짐", "ui-pill is-ok"],
  done: ["반영함", "ui-pill is-ok"],
  skip: ["안 함", "ui-pill"],
};

/** 문서 위 줄: "피드백 N개 중 M개 반영". 누르면 피드백마다 반영함 / 안 할래요(이유), 전후 보기 */
export default function FeedbackTrack({ docId, teamId, readOnly, initial }: { docId: number; teamId: number; readOnly: boolean; initial: FbSummary }) {
  const [data, setData] = useState(initial);
  const [open, setOpen] = useState(false);
  const total = useRef(initial.total);
  total.current = data.total;

  const load = async () => {
    const r = await fetch(`/api/docs/${docId}/feedback`).catch(() => null);
    if (r?.ok) setData(await r.json());
  };
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const off = listen(streamUrl(teamId, docId), (ev) => {
      if (ev.docId !== docId) return;
      if (ev.type === "comments") load();
      // 글을 고치면 고쳐진 피드백을 다시 센다 (잠깐 멈췄을 때)
      else if (ev.type === "doc" && total.current) {
        clearTimeout(t);
        t = setTimeout(load, 2500);
      }
    });
    return () => (clearTimeout(t), off());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, teamId]);
  useEffect(() => {
    if (open) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!data.total) return null;
  const all = data.done === data.total;
  return (
    <>
      <button type="button" className={all ? "ui-pill is-ok fb-btn" : "ui-pill fb-btn"} onClick={() => setOpen(true)} data-tip="피드백 반영">
        피드백 {data.total}개 중 {data.done}개 반영
      </button>
      {open && (
        <Sheet title="피드백 반영" onClose={() => setOpen(false)} wide>
          <p className="fb-sum">
            <strong>
              {data.total}개 중 {data.done}개 반영
            </strong>
            {data.skip > 0 && <span className="ui-meta">안 함 {data.skip}개</span>}
            <span className="ui-bar fb-bar">
              <i style={{ width: `${Math.round((data.done / data.total) * 100)}%` }} />
            </span>
          </p>
          <ol className="ui-list fb-list">
            {data.items.map((it) => (
              <Item key={it.id} docId={docId} it={it} readOnly={readOnly} onSaved={setData} />
            ))}
          </ol>
        </Sheet>
      )}
    </>
  );
}

function Item({ docId, it, readOnly, onSaved }: { docId: number; it: FbItem; readOnly: boolean; onSaved: (s: FbSummary) => void }) {
  const [diffOn, setDiffOn] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [label, cls] = PILL[it.state];

  async function mark(state: "done" | "skip" | "open") {
    setBusy(true);
    const r = await fetch(`/api/docs/${docId}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: it.id, state, reason }),
    }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return toast((await r?.json().catch(() => null))?.error ?? "인터넷이 끊겼어요.", "error");
    setAsking(false);
    setReason("");
    onSaved(await r.json());
    toast(state === "done" ? "반영했어요" : state === "skip" ? "안 하기로 했어요" : "되돌렸어요");
  }

  const parts = diffOn && it.changed ? diffWordsWithSpace(it.before, it.now) : [];
  return (
    <li className="fb-item" data-state={it.state}>
      <div className="fb-top">
        <strong>{it.who}</strong>
        {it.teacher && <span className="ui-pill is-ai">선생님</span>}
        <span className="ui-meta">
          <Time value={it.at} />
        </span>
        <span className={cls}>{label}</span>
      </div>
      {it.quote.trim() && <blockquote className="fb-quote">{it.quote}</blockquote>}
      <p className="fb-body">{it.body}</p>
      {it.state === "skip" && it.reason && <p className="fb-reason">이유: {it.reason}</p>}
      {diffOn && (
        <div className="history-text fb-diff" aria-label="반영 전후">
          {it.changed
            ? parts.map((p, i) => (p.added ? <ins key={i}>{p.value}</ins> : p.removed ? <del key={i}>{p.value}</del> : <span key={i}>{p.value}</span>))
            : it.now || "(빈 칸)"}
        </div>
      )}
      {asking ? (
        <form
          className="fb-ask"
          onSubmit={(e) => {
            e.preventDefault();
            mark("skip");
          }}
        >
          <input aria-label="안 하는 이유" placeholder="안 하는 이유" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} autoFocus required />
          <button type="button" className="btn-sm btn-ghost" onClick={() => setAsking(false)}>
            그만
          </button>
          <button type="submit" className="btn-sm btn-primary" disabled={busy || !reason.trim()}>
            저장
          </button>
        </form>
      ) : (
        <div className="fb-acts">
          {it.quote.trim() && (
            <button type="button" className="btn-sm btn-ghost" aria-pressed={diffOn} onClick={() => setDiffOn(!diffOn)}>
              {it.changed ? "전후 보기" : "그 자리 보기"}
            </button>
          )}
          {!readOnly &&
            (it.state === "done" || it.state === "skip" ? (
              <button type="button" className="btn-sm btn-ghost" disabled={busy} onClick={() => mark("open")}>
                되돌리기
              </button>
            ) : (
              <>
                <button type="button" className="btn-sm btn-ghost" disabled={busy} onClick={() => setAsking(true)}>
                  안 할래요
                </button>
                <button type="button" className="btn-sm btn-primary" disabled={busy} onClick={() => mark("done")}>
                  반영함
                </button>
              </>
            ))}
        </div>
      )}
    </li>
  );
}
