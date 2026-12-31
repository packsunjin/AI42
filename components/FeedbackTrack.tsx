"use client";

import { useEffect, useRef, useState } from "react";
import { listen, streamUrl } from "@/lib/stream";
import type { FbSummary } from "@/lib/feedbackTrackTypes";
import { lazyView } from "./Later";
import "./FeedbackTrack.css";

// 피드백 목록 창 (전후 비교 diff 포함)은 누를 때 받는다
const FeedbackSheet = lazyView(() => import("./FeedbackSheet"));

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
      <button type="button" className={all ? "ui-pill is-ok fb-btn" : "ui-pill fb-btn"} onClick={() => setOpen(true)} data-tip="피드백 반영" aria-label={`피드백 ${data.total}개 중 ${data.done}개 반영`}>
        <span className="fb-long">피드백 {data.total}개 중 {data.done}개 반영</span>
        {/* 폰: 위 줄에서 제목이 잘리지 않게 짧게 (BC r23) */}
        <span className="fb-short">피드백 {data.done}/{data.total}</span>
      </button>
      {open && <FeedbackSheet docId={docId} readOnly={readOnly} data={data} onSaved={setData} onClose={() => setOpen(false)} />}
    </>
  );
}
