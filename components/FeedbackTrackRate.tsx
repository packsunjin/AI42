import { feedbackRate } from "@/lib/feedbackTrack";

/** 선생님 표: 이 보고서가 피드백을 얼마나 반영했는지 (서버에서 센다) */
export default function FeedbackTrackRate({ docId }: { docId: number }) {
  const r = feedbackRate(docId);
  if (!r.total) return null;
  const pct = Math.round((r.done / r.total) * 100);
  return (
    <>
      {" "}
      <span className={r.done === r.total ? "ui-pill is-ok" : "ui-pill"} data-tip={r.skip ? `안 하기로 한 것 ${r.skip}개` : `반영 ${pct}%`}>
        반영 {r.done}/{r.total}
      </span>
    </>
  );
}
