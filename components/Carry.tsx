"use client";

import { useActionState, useEffect, useState } from "react";
import { createDoc } from "@/app/actions";

export const CARRY = "geuljari-draft";

/** 소개 화면에서 고치던 글을 가입한 뒤에 문서로 만든다. 글은 이 탭에만 있고, 문서가 되거나 탭을 닫으면 없어진다 */
export default function Carry({ teamId = 0 }: { teamId?: number }) {
  const [text, setText] = useState("");
  const [state, act, busy] = useActionState(createDoc.bind(null, teamId), undefined);
  useEffect(() => setText(sessionStorage.getItem(CARRY) ?? ""), []);
  useEffect(() => {
    if (state?.error) sessionStorage.setItem(CARRY, text); // 못 만들었으면 글은 그대로
  }, [state, text]);
  if (!text) return null;

  return (
    <section className="card">
      <h2>소개 화면에서 고치던 글이 있어요</h2>
      <p className="muted">
        “{text.split("\n").filter((l) => l.trim()).slice(0, 2).join(" ").slice(0, 60)}…” {!teamId && "모둠을 만들거나 들어가면 바로 문서로 만들 수 있어요."}
      </p>
      {state?.error && <p role="alert">{state?.error}</p>}
      <form
        className="row"
        action={(form) => {
          form.set("kind", "report");
          form.set("file", new File([text], "초안.txt", { type: "text/plain" }));
          sessionStorage.removeItem(CARRY);
          act(form);
        }}
      >
        {teamId > 0 && (
          <>
            <input name="title" aria-label="문서 제목" defaultValue="우리 모둠 보고서" maxLength={100} required style={{ maxWidth: 280 }} />
            <button type="submit" disabled={busy}>
              {busy ? "만드는 중…" : "문서로 만들기"}
            </button>
          </>
        )}
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            sessionStorage.removeItem(CARRY);
            setText("");
          }}
        >
          버리기
        </button>
      </form>
    </section>
  );
}
