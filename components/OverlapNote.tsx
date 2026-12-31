"use client";

import { useEffect, useState } from "react";
import Sheet from "./Sheet";
import OverlapList from "./OverlapList";
import { toast } from "./Toast";
import type { Angle } from "@/lib/overlapWords";

type Data = { items: { title: string; words: string[] }[]; angles: Angle[] };

/** 문서 위 줄: 같은 반 다른 모둠과 주제가 겹치면 "비슷한 주제 N개". 누르면 제목과 다르게 갈 길 */
export default function OverlapNote({ docId, title }: { docId: number; title: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let off = false;
    fetch(`/api/docs/${docId}/overlap`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Data | null) => {
        if (off || !d) return;
        setData(d);
        // 이 제목으로 처음 볼 때만 한 번 알린다 (만들거나 이름을 바꾼 뒤)
        const key = `ai42-overlap-${docId}`;
        if (d.items.length && localStorage.getItem(key) !== title) toast(`우리 반에 비슷한 주제가 ${d.items.length}개 있어요`);
        localStorage.setItem(key, title);
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [docId, title]);
  if (!data?.items.length) return null;
  return (
    <>
      <button type="button" className="ui-pill overlap-btn" onClick={() => setOpen(true)} data-tip="다른 모둠과 겹치는 주제">
        비슷한 주제 {data.items.length}개
      </button>
      {open && (
        <Sheet title="주제 겹침" onClose={() => setOpen(false)}>
          <OverlapList items={data.items} angles={data.angles} />
        </Sheet>
      )}
    </>
  );
}
