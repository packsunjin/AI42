"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { createTeam, startHome, type FormState } from "@/app/actions";

const CHIPS: [string, string][] = [
  ["report", "탐구 보고서"],
  ["selfeval", "세특 자기평가"],
  ["slides", "발표 PPT"],
  ["experiment", "실험 보고서"],
];

/** 홈 가운데 큰 칸: 제목 쓰고 Enter 면 보고서. 모둠이 없으면 이 칸이 새 모둠 */
export default function HomeStart({ name, team }: { name: string; team: boolean }) {
  const [state, act, pending] = useActionState<FormState, FormData>(team ? startHome : createTeam, undefined);
  const [kind, setKind] = useState(state?.values?.kind ?? "");
  const [q, setQ] = useState(state?.values?.q ?? state?.values?.name ?? "");
  const [up, setUp] = useState(false); // 준비 전에는 단추를 막지 않는다
  useEffect(() => setUp(true), []);
  return (
    <section className="home-start" id="start" aria-labelledby="start-h">
      <h1 id="start-h">{team ? `${name}님, 오늘은 뭘 쓸까요?` : `${name}님, 모둠부터 만들어요`}</h1>
      <form action={act} className="home-box" id={team ? undefined : "new"}>
        <label className="sr-only" htmlFor="start-q">
          {team ? "보고서 제목" : "모둠 이름"}
        </label>
        <input
          id="start-q"
          name={team ? "q" : "name"}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={team ? "보고서 제목" : "모둠 이름"}
          autoComplete="off"
          maxLength={team ? 100 : 50}
          required
        />
        <input type="hidden" name="kind" value={kind} />
        <button type="submit" aria-label={team ? "만들기" : "모둠 만들기"} disabled={up && (pending || !q.trim())}>
          <ArrowUp size={20} aria-hidden />
          {!team && <span className="sr-only">모둠 만들기</span>}
        </button>
      </form>
      {!team && (
        <textarea
          className="home-topic"
          form="new"
          name="description"
          rows={2}
          maxLength={500}
          aria-label="탐구 주제 (선택)"
          placeholder="탐구 주제 (선택)"
          defaultValue={state?.values?.description ?? ""}
        />
      )}
      {state?.error && <p role="alert">{state.error}</p>}
      {team && (
        <div className="home-chips" role="group" aria-label="종류">
          {CHIPS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(kind === id ? "" : id)}>
              {label}
            </button>
          ))}
          <Link href="/topics">주제 찾기</Link>
        </div>
      )}
    </section>
  );
}
