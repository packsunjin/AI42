"use client";

import { useActionState, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { setCareers } from "@/app/actions";
import { CAREER_KEY, CAREERS, careersOf } from "@/lib/careers";

/** 이 브라우저의 빈 곳 찾기가 진로 이름으로 묻게 (lib/gaps.ts) */
export function CareerSync({ career }: { career: string }) {
  useEffect(() => {
    try {
      localStorage.setItem(CAREER_KEY, career);
    } catch {}
  }, [career]);
  return null;
}

/** 설정 > 일반의 희망 진로 줄: 두 개까지, 목록에서 고르거나 직접 */
export default function CareerForm({ career }: { career: string }) {
  const [state, act, pending] = useActionState(setCareers, undefined);
  const now = state?.values ? [state.values.c1, state.values.c2].filter(Boolean).join(", ") : career;
  const [c1 = "", c2 = ""] = careersOf(now);
  return (
    <details className="acc-fold" id="career">
      <summary>
        <span>희망 진로</span>
        <span className="ui-row-meta">{now || "없음"}</span>
        <ChevronDown size={18} className="acc-chev" aria-hidden />
      </summary>
      <CareerSync career={now} />
      <form action={act} className="form form-inline">
        <datalist id="careers">
          {CAREERS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <p>
          <label>
            첫째
            <input name="c1" list="careers" defaultValue={c1} key={"1" + c1} maxLength={18} placeholder="의학" />
          </label>
        </p>
        <p>
          <label>
            둘째
            <input name="c2" list="careers" defaultValue={c2} key={"2" + c2} maxLength={18} placeholder="컴퓨터공학" />
          </label>
        </p>
        <button type="submit" className="btn" disabled={pending}>
          저장
        </button>
        {state?.message && <p role="status">{state.message}</p>}
      </form>
    </details>
  );
}
