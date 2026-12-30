"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { listen, streamUrl } from "@/lib/stream";
import { linesOf, meetingText, type Meeting, type MeetingTask } from "@/lib/meetingLines";
import { dayLabel } from "@/lib/when";
import CopyButton from "./CopyButton";
import { toast } from "./Toast";

type Who = { id: number; name: string };
type Text = "day" | "decided" | "todo" | "next_day" | "next_what";
type Loaded = { meeting: Meeting; tasks: MeetingTask[] } | null;

/**
 * 회의록 칸들 (lib/meeting.ts). 쓰면 잠깐 뒤 그 칸만 저장하고, 다른 모둠원이 고친 칸은 바로 받아 온다.
 * 내가 쓰고 있는 칸은 덮지 않는다. 할 일 칸의 줄은 미리 보여 주고 "할 일로 넣기"로 할 일 탭에 넣는다
 */
export default function MeetingEditor({
  teamId,
  me,
  canEdit,
  today,
  crew,
  initial,
  initialTasks,
  prev,
  save,
  load,
  toTasks,
}: {
  teamId: number;
  me: number;
  canEdit: boolean;
  today: string;
  crew: Who[];
  initial: Meeting;
  initialTasks: MeetingTask[];
  prev: { day: string; tasks: MeetingTask[] } | null;
  save: (field: string, value: string) => Promise<string | null>;
  load: () => Promise<Loaded>;
  toTasks: () => Promise<{ n: number } | { error: string }>;
}) {
  const [m, setM] = useState(initial);
  const [tasks, setTasks] = useState(initialTasks);
  const [state, setState] = useState<"" | "saving" | "saved" | "fail">("");
  const [other, setOther] = useState("");
  const [making, start] = useTransition();
  const dirty = useRef(new Map<string, string>()); // 아직 안 보낸 칸
  const focus = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const otherTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flush = async () => {
    clearTimeout(timer.current);
    const list = [...dirty.current];
    dirty.current.clear();
    if (!list.length) return;
    setState("saving");
    for (const [f, v] of list) {
      const err = await save(f, v).catch(() => "저장하지 못했어요.");
      if (err) {
        setState("fail");
        toast(err, "error");
        return;
      }
    }
    setState("saved");
  };
  const set = (f: Text | "attend", v: string, now = false) => {
    setM((x) => ({ ...x, [f]: v }));
    dirty.current.set(f, v);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, now ? 0 : 700);
  };

  // 다른 모둠원이 고치면 받아 온다 (내가 쓰는 칸, 안 보낸 칸은 그대로)
  useEffect(() => {
    const off = listen(streamUrl(teamId), (ev) => {
      if (ev.type !== "meeting" || ev.id !== initial.id || ev.by === me) return;
      if (ev.name) {
        setOther(ev.name);
        clearTimeout(otherTimer.current);
        otherTimer.current = setTimeout(() => setOther(""), 4000);
      }
      load()
        .then((r) => {
          if (!r) return;
          setTasks(r.tasks);
          setM((x) => {
            const y = { ...r.meeting };
            for (const k of ["day", "attend", "decided", "todo", "next_day", "next_what"] as const) if (focus.current === k || dirty.current.has(k)) y[k] = x[k];
            return y;
          });
        })
        .catch(() => {});
    });
    return () => {
      off();
      clearTimeout(otherTimer.current);
    };
  }, [teamId, me, initial.id, load]);
  // 떠나기 전에 남은 것 보내기
  useEffect(() => {
    const leave = () => void flush();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      void flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const attend = new Set(m.attend.split(",").filter(Boolean).map(Number));
  const lines = useMemo(() => linesOf(m.todo, crew, today), [m.todo, crew, today]);
  const made = new Set(tasks.map((t) => t.title));
  const fresh = lines.filter((l) => !made.has(l.title));
  const nameOf = (id: number | null) => crew.find((c) => c.id === id)?.name ?? null;
  const short = (d: string | null) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8))}` : "");
  const text = meetingText(m, crew, tasks);
  const prevLeft = prev ? prev.tasks.filter((t) => !t.done).length : 0;

  const field = (f: Text) => ({
    value: m[f],
    readOnly: !canEdit,
    onChange: (e: { target: { value: string } }) => set(f, e.target.value, f === "day" || f === "next_day"),
    onFocus: () => (focus.current = f),
    onBlur: () => {
      focus.current = null;
      void flush();
    },
  });

  const make = () =>
    start(async () => {
      await flush();
      const r = await toTasks();
      if ("error" in r) return void toast(r.error, "error");
      toast(r.n ? `할 일 ${r.n}개를 넣었어요` : "이미 다 넣었어요");
      const x = await load();
      if (x) setTasks(x.tasks);
    });

  return (
    <section className="ui-sheet mtg" aria-labelledby="mtg-h">
      <div className="ui-sheet-head mtg-head">
        <h2 id="mtg-h">{dayLabel(m.day)} 회의</h2>
        <span className="mtg-state" role="status">
          {other ? `${other}님이 고치는 중` : state === "saving" ? "저장 중" : state === "saved" ? "저장됨" : state === "fail" ? "저장 못 함" : ""}
        </span>
      </div>

      <div className="mtg-grid">
        <label className="mtg-field">
          회의 날짜
          <input type="date" aria-label="회의 날짜" {...field("day")} />
        </label>

        <fieldset className="mtg-field mtg-attend">
          <legend>참석 {attend.size}/{crew.length}</legend>
          <div className="mtg-people">
            {crew.map((c) => (
              <button
                key={c.id}
                type="button"
                className="mtg-person"
                aria-pressed={attend.has(c.id)}
                disabled={!canEdit}
                onClick={() => {
                  const s = new Set(attend);
                  if (s.has(c.id)) s.delete(c.id);
                  else s.add(c.id);
                  set("attend", [...s].join(","), true);
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      {prev && prev.tasks.length > 0 && (
        <div className="mtg-field mtg-prev">
          <h3>
            지난 회의 할 일 <span className="ui-meta">{prev.day}, {prevLeft ? `${prevLeft}개 남음` : "다 끝냄"}</span>
          </h3>
          <ul className="mtg-tasks">
            {prev.tasks.map((t) => (
              <li key={t.id} className={t.done ? "is-done" : ""}>
                <span>{t.title}</span>
                <span className="ui-meta">{[t.who, t.done ? "끝냄" : short(t.due)].filter(Boolean).join(", ")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <label className="mtg-field">
        정한 것
        <textarea aria-label="정한 것" rows={4} placeholder={"주제: 교내 급식 잔반 줄이기\n설문은 1학년 3개 반"} {...field("decided")} />
      </label>

      <div className="mtg-field">
        <label>
          할 일
          <textarea aria-label="할 일" rows={4} placeholder={"설문지 만들기 - 이서연, 금요일까지\n자료 찾기 - 김민수, 1/5"} {...field("todo")} />
        </label>
        {lines.length > 0 && (
          <ul className="mtg-tasks mtg-preview" aria-label="할 일 미리 보기">
            {lines.map((l) => (
              <li key={l.title} className={made.has(l.title) ? "is-made" : ""}>
                <span>{l.title}</span>
                <span className="ui-meta">{[nameOf(l.who) ?? "맡은 사람 없음", short(l.due)].filter(Boolean).join(", ")}</span>
              </li>
            ))}
          </ul>
        )}
        {canEdit && fresh.length > 0 && (
          <button type="button" className="btn btn-primary btn-sm mtg-make" onClick={make} disabled={making}>
            {making ? "넣는 중" : `할 일로 넣기 ${fresh.length}개`}
          </button>
        )}
        {tasks.length > 0 && (
          <p className="ui-meta mtg-made">
            할 일 탭에 {tasks.length}개, {tasks.filter((t) => t.done).length}개 끝냄 <Link href={`/teams/${teamId}/tasks`}>할 일 보기</Link>
          </p>
        )}
      </div>

      <div className="mtg-grid">
        <label className="mtg-field">
          다음 회의
          <input type="date" aria-label="다음 회의" {...field("next_day")} />
        </label>
        <label className="mtg-field">
          다음에 할 것
          <textarea aria-label="다음에 할 것" rows={2} placeholder="설문 결과 같이 보기" {...field("next_what")} />
        </label>
      </div>

      {text.includes("\n") && (
        <div className="mtg-copy">
          <pre className="mtg-text">{text}</pre>
          <CopyButton text={text} label="보고서용 복사" />
        </div>
      )}
    </section>
  );
}
