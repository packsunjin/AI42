"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addPlan } from "@/app/actions";
import { planSchedule, type Mate } from "@/lib/schedule";
import { toast } from "./Toast";

/** 일정 짜기: 내는 날에서 거꾸로 센 단계를 먼저 보여 주고, 날과 담당을 고친 뒤 할 일로 넣는다 */
export default function SchedulePlan(p: { teamId: number; docId: number; title: string; kind: string; due: string; today: string; mates: Mate[]; open?: boolean }) {
  const plan = planSchedule(p.kind, p.due, p.today, p.mates);
  const [rows, setRows] = useState(plan.steps);
  const [busy, start] = useTransition();
  const router = useRouter();
  const set = (i: number, v: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...v } : x)));
  const put = () =>
    start(async () => {
      const err = await addPlan(p.teamId, p.docId, rows);
      if (err) toast(err, "error");
      else {
        toast(`할 일 ${rows.length}개를 넣었어요.`);
        router.refresh();
      }
    });

  return (
    <details className="task-add plan" id={`plan-${p.docId}`} open={p.open}>
      <summary className="btn btn-sm">일정 짜기: {p.title}</summary>
      {plan.warn && <p className="plan-warn" role="note">{plan.warn}</p>}
      {rows.length > 0 && (
        <>
          <ul className="ui-list plan-list">
            {rows.map((r, i) => (
              <li key={i} className="ui-row">
                <span className="ui-row-main">
                  <span className="ui-row-title">{r.title}</span>
                </span>
                <span className="ui-row-end">
                  <input type="date" aria-label={`${r.title} 날`} value={r.day} max={p.due} onChange={(e) => set(i, { day: e.target.value })} />
                  <select aria-label={`${r.title} 맡을 사람`} value={r.who ?? ""} onChange={(e) => set(i, { who: Number(e.target.value) || null })}>
                    <option value="">없음</option>
                    {p.mates.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </span>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={put}>
            할 일로 넣기
          </button>
        </>
      )}
    </details>
  );
}
