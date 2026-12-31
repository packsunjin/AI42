"use client";

import Link from "next/link";
import { useActionState } from "react";
import { topicDoc } from "@/app/actions";

/** 주제 하나로 고른 모둠에 탐구 보고서 만들기. 과목과 진로를 같이 보내 첫 칸을 채운다 */
export default function CareerTopicStart({ title, subject, career, teams }: { title: string; subject: string; career: string; teams: { id: number; name: string }[] }) {
  const [state, act, pending] = useActionState(topicDoc, undefined);
  if (!teams.length) return <Link href="/teams#new">모둠 만들고 쓰기</Link>;
  return (
    <form action={act} className="form form-inline">
      <input type="hidden" name="title" value={title} />
      <input type="hidden" name="kind" value="inquiry" />
      <input type="hidden" name="subject" value={subject} />
      <input type="hidden" name="career" value={career} />
      {teams.length > 1 ? (
        <label>
          모둠
          <select name="team" defaultValue={teams[0].id}>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="team" value={teams[0].id} />
      )}
      <button type="submit" className="btn" disabled={pending}>
        보고서 만들기
      </button>
      {state?.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
