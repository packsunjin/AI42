"use client";

import { Plus } from "lucide-react";
import { stats } from "@/lib/measure";

/** 3번 재기: 같은 것을 여러 번 잰 값. 평균과 범위는 바로 보인다 (서버도 다시 낸다, lib/measure.ts) */
export default function MeasureRepeat({ trials, unit, onChange }: { trials: string[]; unit: string; onChange: (t: string[]) => void }) {
  const s = stats(trials);
  const set = (i: number, v: string) => onChange(trials.map((t, j) => (j === i ? v : t)));
  return (
    <div className="measure-rep">
      <div className="measure-trials">
        {trials.map((t, i) => (
          <input key={i} aria-label={`${i + 1}회`} placeholder={`${i + 1}회`} inputMode="decimal" value={t} maxLength={15} enterKeyHint={i + 1 < trials.length ? "next" : "send"} onChange={(e) => set(i, e.target.value)} />
        ))}
        {trials.length < 10 && (
          <button type="button" className="btn btn-sm btn-ghost" data-tip="한 번 더" aria-label="한 번 더 재기" onClick={() => onChange([...trials, ""])}>
            <Plus size={16} aria-hidden />
          </button>
        )}
      </div>
      <output className="measure-avg" aria-label="평균">
        {s ? (
          <>
            평균 <b>{s.mean}</b>
            {unit && ` ${unit}`}
            <small>
              {s.n}번, 범위 {s.spread}
            </small>
          </>
        ) : (
          <small>두 번부터 평균이 나와요</small>
        )}
      </output>
    </div>
  );
}
