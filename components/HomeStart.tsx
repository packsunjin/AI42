"use client";

import { useActionState, useState } from "react";
import { ArrowUp } from "lucide-react";
import { startHome, type FormState } from "@/app/actions";

const CHIPS: [string, string][] = [
  ["report", "탐구 보고서"],
  ["selfeval", "세특 자기평가"],
  ["slides", "발표 PPT"],
  ["experiment", "실험 보고서"],
];

/** 홈 가운데 큰 칸: 제목 쓰고 Enter 면 보고서 (모둠이 없으면 모둠) */
export default function HomeStart({ name, team }: { name: string; team: boolean }) {
  const [state, act, pending] = useActionState<FormState, FormData>(startHome, undefined);
  const [kind, setKind] = useState(state?.values?.kind ?? "");
  const [q, setQ] = useState(state?.values?.q ?? "");
  return (
    <section className="home-start" id="start" aria-labelledby="start-h">
      <h1 id="start-h">{name}님, 오늘은 뭘 쓸까요?</h1>
      <form action={act} className="home-box">
        <label className="sr-only" htmlFor="start-q">
          {team ? "보고서 제목" : "모둠 이름"}
        </label>
        <input
          id="start-q"
          name="q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={team ? "보고서 제목" : "모둠 이름"}
          autoComplete="off"
          maxLength={100}
          required
        />
        <input type="hidden" name="kind" value={kind} />
        <button type="submit" aria-label="만들기" disabled={pending || !q.trim()}>
          <ArrowUp size={20} aria-hidden />
        </button>
      </form>
      {state?.error && <p role="alert">{state.error}</p>}
      {team && (
        <div className="home-chips" role="group" aria-label="종류">
          {CHIPS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(kind === id ? "" : id)}>
              {label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
