"use client";

import { useState, useTransition } from "react";
import { deleteExam, saveExam } from "@/app/calendar/actions";
import { span, type Exam } from "@/lib/calendarDays";
import { toast } from "./Toast";

/** 시험 기간 적기: 이름, 시작, 끝. 달력이 이 기간에 겹치는 수행평가를 알려 준다 */
export default function CalendarExams({ exams, onChange, today }: { exams: Exam[]; onChange: (e: Exam[]) => void; today: string }) {
  const [name, setName] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [busy, go] = useTransition();

  function add(e: React.FormEvent) {
    e.preventDefault();
    go(async () => {
      const r = await saveExam(name || "시험 기간", start, end || start);
      if ("error" in r) return toast(r.error, "error");
      onChange(r.exams);
      setName("");
      setStart("");
      setEnd("");
      toast("시험 기간을 넣었어요");
    });
  }

  return (
    <section className="ui-sheet cal-exams" aria-labelledby="cal-exams-h">
      <div className="ui-sheet-head">
        <h2 id="cal-exams-h">시험 기간</h2>
      </div>
      {exams.length > 0 && (
        <ul className="ui-list">
          {exams.map((x) => (
            <li key={x.id} className="ui-row" data-past={x.end < today ? "" : undefined}>
              <span className="ui-row-main">
                <span className="ui-row-title">{x.name}</span>
                <span className="ui-row-meta">{span(x.start, x.end)}</span>
              </span>
              <span className="ui-row-end">
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  aria-label={`${x.name} 지우기`}
                  disabled={busy}
                  onClick={() => go(async () => { const r = await deleteExam(x.id); if (Array.isArray(r)) onChange(r); /* 둘러보기는 { error } */ })}
                >
                  지우기
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <form className="cal-exam-form" onSubmit={add}>
        <label className="cal-wide">
          이름
          <input name="exam_name" value={name} onChange={(e) => setName(e.target.value)} placeholder="2학기 기말고사" maxLength={30} />
        </label>
        <label>
          시작
          <input type="date" name="exam_start" value={start} onChange={(e) => setStart(e.target.value)} required />
        </label>
        <label>
          끝
          <input type="date" name="exam_end" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <button type="submit" className="btn btn-sm btn-primary cal-wide" disabled={busy}>
          시험 기간 넣기
        </button>
      </form>
    </section>
  );
}
