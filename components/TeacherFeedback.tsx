"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sendTeacherFeedback } from "@/app/actions";
import type { Part } from "@/lib/teacher";
import { toast } from "./Toast";

/** 왼쪽은 소제목마다 학생 글, 오른쪽은 그 칸에 남길 말. 한 번에 피드백 댓글로 보낸다 */
export default function TeacherFeedback({
  classId,
  docId,
  parts,
  given,
}: {
  classId: number;
  docId: number;
  parts: Part[];
  given: { id: number; body: string; at: string }[][];
}) {
  const [notes, setNotes] = useState<string[]>(() => parts.map(() => ""));
  const [busy, start] = useTransition();
  const router = useRouter();
  const count = notes.filter((n) => n.trim()).length;
  const send = () =>
    start(async () => {
      const items = parts.map((p, i) => ({ quote: p.head, body: notes[i] })).filter((x) => x.body.trim());
      const res = await sendTeacherFeedback(classId, docId, items);
      if ("error" in res) return toast(res.error, "error");
      toast(`피드백 ${res.sent}개를 남겼어요`);
      setNotes(parts.map(() => ""));
      router.refresh();
    });

  return (
    <section className="ui-sheet tch-fb">
      <div className="ui-sheet-head">
        <h2>
          칸마다 피드백<span className="ui-num">{parts.length}</span>
        </h2>
        <button type="button" onClick={send} disabled={busy || count === 0}>
          {busy ? "보내는 중" : count ? `피드백 ${count}개 보내기` : "피드백 보내기"}
        </button>
      </div>
      <ol className="tch-fb-list">
        {parts.map((p, i) => (
          <li key={i} className="tch-fb-row">
            <div className="tch-fb-text">
              <h3>{p.title}</h3>
              {p.text ? <p>{p.text}</p> : <p className="ui-empty">비어 있어요</p>}
            </div>
            <div className="tch-fb-say">
              {given[i]?.map((g) => (
                <p key={g.id} className="tch-fb-given">
                  {g.body}
                </p>
              ))}
              <textarea
                aria-label={`${p.title} 피드백`}
                rows={3}
                value={notes[i]}
                maxLength={2000}
                placeholder="이 칸에 남길 말"
                onChange={(e) => setNotes((n) => n.map((v, j) => (j === i ? e.target.value : v)))}
              />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
