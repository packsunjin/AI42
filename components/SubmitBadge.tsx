"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import "./Submit.css";

type Last = { id: number; at: string; day: string; spots: number };

/** 문서 위 줄: "12월 20일 제출본", 그 뒤에 고쳤으면 "제출 뒤 고친 곳 N곳". 쓰는 동안 30초마다 다시 센다 */
export default function SubmitBadge({ docId, initial }: { docId: number; initial: Last | null }) {
  const [last, setLast] = useState(initial);
  useEffect(() => {
    if (!initial) return;
    const t = setInterval(async () => {
      if (document.hidden) return;
      const r = await fetch(`/api/docs/${docId}/submit`).catch(() => null);
      const j = r?.ok ? await r.json().catch(() => null) : null;
      if (j) setLast(j.last);
    }, 30000);
    return () => clearInterval(t);
  }, [docId, initial]);
  useEffect(() => setLast(initial), [initial]);
  if (!last) return null;
  return (
    <span className="submit-badge">
      <Link href={`/docs/${docId}/submitted`} className="ui-pill is-ok" data-tip="제출본 보기">
        <span>
          <span className="submit-day">{last.day} </span>제출본
        </span>
      </Link>
      {last.spots > 0 && (
        <Link href={`/docs/${docId}/submitted?show=diff`} className="ui-pill is-hl" data-tip="제출본과 비교">
          제출 뒤 고친 곳 {last.spots}곳
        </Link>
      )}
    </span>
  );
}
