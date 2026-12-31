"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  addDays,
  addMonths,
  dday,
  md,
  monthDays,
  monthStart,
  subjectColor,
  thisWeek,
  warnings,
  weekDays,
  weekStart,
  type CalItem,
  type Exam,
} from "@/lib/calendarDays";
import CalendarExams from "./CalendarExams";

const HEAD = ["월", "화", "수", "목", "금", "토", "일"];
const KIND = { due: "내는 날", task: "할 일" } as const;

/** 수행평가 달력: 달/주 보기, 몰린 주와 시험 기간 경고, 이번 주 할 것, 시험 기간 적기 */
export default function CalendarView({ items, exams: first, today }: { items: CalItem[]; exams: Exam[]; today: string }) {
  const [view, setView] = useState<"month" | "week">("month");
  const [at, setAt] = useState(today); // 보는 달(또는 주)의 아무 날
  const [pick, setPick] = useState(today);
  const [exams, setExams] = useState(first);

  const byDay = useMemo(() => {
    const m = new Map<string, CalItem[]>();
    for (const i of items) m.set(i.day, [...(m.get(i.day) ?? []), i]);
    return m;
  }, [items]);
  const busy = useMemo(() => {
    const n = new Map<string, number>();
    for (const i of items) n.set(weekStart(i.day), (n.get(weekStart(i.day)) ?? 0) + 1);
    return new Set([...n].filter(([, c]) => c >= 3).map(([w]) => w));
  }, [items]);
  const examOn = (d: string) => exams.find((e) => d >= e.start && d <= e.end);
  const warns = warnings(items, exams, today);
  const week = thisWeek(items, today);
  const subjects = [...new Set(items.map((i) => i.subject))];

  const days = view === "month" ? monthDays(at) : weekDays(at);
  const move = (n: number) => setAt(view === "month" ? addMonths(at, n) : addDays(weekStart(at), n * 7));
  const num = (d: string) => (view === "week" ? `${HEAD[(new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7]} ${Number(d.slice(8))}` : String(Number(d.slice(8))));
  const title = view === "month" ? `${at.slice(0, 4)}년 ${Number(at.slice(5, 7))}월` : `${md(weekStart(at))} 주`;
  const picked = byDay.get(pick) ?? [];

  const chip = (i: CalItem, full = false) => (
    <Link
      key={i.key}
      href={i.href}
      className="cal-chip"
      data-kind={i.kind}
      style={{ "--c": subjectColor(i.subject) } as React.CSSProperties}
      title={`${KIND[i.kind]}: ${i.title} (${i.team})`}
    >
      <span className="cal-chip-t">{i.title}</span>
      {full && (
        <span className="cal-chip-m">
          {KIND[i.kind]}, {i.subject}
        </span>
      )}
    </Link>
  );

  return (
    <div className="cal-wrap">
      <div className="cal-main">
        {warns.length > 0 && (
          <ul className="cal-warns" aria-label="경고">
            {warns.map((w) => (
              <li key={w.kind + w.from + w.text} className="ui-banner" data-kind={w.kind}>
                <span>{w.text}</span>
                <button type="button" className="btn btn-sm" onClick={() => { setView("week"); setAt(w.from); setPick(w.from); }}>
                  그 주 보기
                </button>
              </li>
            ))}
          </ul>
        )}
        <section className="ui-sheet cal-board" aria-label="달력">
          <div className="cal-bar">
            <h2>{title}</h2>
            <div className="cal-nav">
              <button type="button" className="btn btn-sm btn-ghost" aria-label="이전" onClick={() => move(-1)}>
                <ChevronLeft size={18} aria-hidden />
              </button>
              <button type="button" className="btn btn-sm" onClick={() => { setAt(today); setPick(today); }}>
                오늘
              </button>
              <button type="button" className="btn btn-sm btn-ghost" aria-label="다음" onClick={() => move(1)}>
                <ChevronRight size={18} aria-hidden />
              </button>
            </div>
            <div className="cal-views" role="tablist" aria-label="보기">
              {(["month", "week"] as const).map((v) => (
                <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => { setView(v); if (v === "week") setAt(pick); }}>
                  {v === "month" ? "달" : "주"}
                </button>
              ))}
            </div>
          </div>
          <div className="cal-grid" data-view={view}>
            {HEAD.map((h) => (
              <div key={h} className="cal-head" aria-hidden>
                {h}
              </div>
            ))}
            {days.map((d) => {
              const list = byDay.get(d) ?? [];
              const ex = examOn(d);
              const max = view === "month" ? 3 : 99;
              return (
                <div
                  key={d}
                  className="cal-day"
                  data-day={d}
                  data-out={view === "month" && d.slice(0, 7) !== monthStart(at).slice(0, 7) ? "" : undefined}
                  data-today={d === today ? "" : undefined}
                  data-busy={busy.has(weekStart(d)) ? "" : undefined}
                  data-exam={ex ? "" : undefined}
                  data-pick={d === pick ? "" : undefined}
                >
                  <button type="button" className="cal-num" aria-label={`${num(d)}, ${md(d)} ${list.length ? `${list.length}개` : "없음"}`} aria-pressed={d === pick} onClick={() => setPick(d)}>
                    <span>{num(d)}</span>
                    {list.length > 0 && (
                      <span className="cal-dots" aria-hidden>
                        {list.slice(0, 4).map((i) => (
                          <i key={i.key} style={{ background: subjectColor(i.subject) }} />
                        ))}
                      </span>
                    )}
                  </button>
                  {ex && <span className="cal-exam">{ex.name}</span>}
                  <div className="cal-items">
                    {list.slice(0, max).map((i) => chip(i, view === "week"))}
                    {list.length > max && (
                      <button type="button" className="cal-more" onClick={() => setPick(d)}>
                        {list.length - max}개 더
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {subjects.length > 0 && (
            <ul className="cal-legend" aria-label="과목 색">
              {subjects.map((s) => (
                <li key={s}>
                  <i style={{ background: subjectColor(s) }} aria-hidden />
                  {s}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="ui-sheet cal-picked" aria-labelledby="cal-picked-h">
          <div className="ui-sheet-head">
            <h2 id="cal-picked-h">
              {md(pick)}
              {examOn(pick) && <span className="ui-pill is-red cal-pill">{examOn(pick)!.name}</span>}
            </h2>
          </div>
          {picked.length ? <Rows list={picked} today={today} /> : <p className="ui-empty">이날은 낼 것이 없어요</p>}
        </section>
      </div>
      <aside className="cal-side">
        <section className="ui-sheet cal-week" aria-labelledby="cal-week-h">
          <div className="ui-sheet-head">
            <h2 id="cal-week-h">
              이번 주 할 것<span className="ui-num">{week.length}</span>
            </h2>
          </div>
          {week.length ? <Rows list={week} today={today} /> : <p className="ui-empty">이번 주는 낼 것이 없어요</p>}
        </section>
        <CalendarExams exams={exams} onChange={setExams} today={today} />
      </aside>
    </div>
  );
}

function Rows({ list, today }: { list: CalItem[]; today: string }) {
  return (
    <ul className="ui-list cal-rows">
      {list.map((i) => {
        const left = dday(today, i.day);
        return (
          <li key={i.key}>
            <Link href={i.href} className="ui-row">
              <i className="cal-bar-c" style={{ background: subjectColor(i.subject) }} aria-hidden />
              <span className="ui-row-main">
                <span className="ui-row-title">{i.title}</span>
                <span className="ui-row-meta">
                  {KIND[i.kind]}, {i.team}
                </span>
              </span>
              <span className="ui-row-end">
                <span className={`ui-pill${i.day < today ? " is-red" : i.day === today ? " is-hl" : ""}`}>{left}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
