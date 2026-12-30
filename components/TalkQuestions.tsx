"use client";

import { useCallback, useEffect, useState } from "react";
import "@/app/styles/present.css";
import { listen, streamUrl } from "@/lib/stream";
import type { TalkQuestion } from "@/lib/talk";
import { toast } from "./Toast";

/** 청중 질문: 친구가 발표 장마다 남긴 질문. 받아 오고, 남기고, 답하고, 지운다 */
export function useTalk(docId: number, teamId: number) {
  const api = `/api/docs/${docId}/talk`;
  const [list, setList] = useState<TalkQuestion[]>([]);
  const load = useCallback(async () => {
    const res = await fetch(api).catch(() => null);
    if (res?.ok) setList((await res.json()).questions);
  }, [api]);
  useEffect(() => {
    void load();
    return listen(streamUrl(teamId, docId), (e) => e.type === "talk" && e.docId === docId && void load());
  }, [teamId, docId, load]);
  const send = useCallback(
    async (method: string, body?: object, q = "") => {
      const res = await fetch(api + q, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) }).catch(() => null);
      const out = await res?.json().catch(() => null);
      if (!res?.ok) return toast(out?.error ?? "인터넷을 확인해 주세요.", "error"), false;
      setList(out.questions);
      return true;
    },
    [api],
  );
  return {
    list,
    ask: (slide: string, title: string, text: string) => send("POST", { slide, title, text }),
    answer: (id: number, answer: string) => send("PATCH", { id, answer }),
    drop: (id: number) => send("DELETE", undefined, `?id=${id}`),
  };
}
export type Talk = ReturnType<typeof useTalk>;

/** 지금 장의 질문 */
export function TalkAsk({ talk, slide, title, me, canAnswer }: { talk: Talk; slide: string; title: string; me: number; canAnswer: boolean }) {
  const [text, setText] = useState("");
  const mine = talk.list.filter((q) => q.slide === slide);
  return (
    <section className="ui-sheet talk-ask" aria-label="청중 질문">
      <div className="ui-sheet-head">
        <h2>
          청중 질문{mine.length > 0 && <span className="ui-num">{mine.length}</span>}
        </h2>
      </div>
      {mine.length > 0 && (
        <ul className="talk-qs">
          {mine.map((q) => (
            <TalkItem key={q.id} q={q} talk={talk} canAnswer={canAnswer} canDrop={canAnswer || q.by === me} />
          ))}
        </ul>
      )}
      <form
        className="talk-new"
        onSubmit={async (e) => {
          e.preventDefault();
          if (text.trim() && (await talk.ask(slide, title, text))) setText("");
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} aria-label="이 장에 질문 남기기" placeholder="청중이라면 무엇이 궁금할까요?" />
        <button type="submit" className="btn btn-sm" disabled={!text.trim()}>
          질문 남기기
        </button>
      </form>
    </section>
  );
}

function TalkItem({ q, talk, canAnswer, canDrop }: { q: TalkQuestion; talk: Talk; canAnswer: boolean; canDrop: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(q.answer);
  useEffect(() => setText(q.answer), [q.answer]);
  return (
    <li className={q.answer ? "is-done" : undefined}>
      <p className="talk-q">
        <b>{q.name}</b> {q.text}
      </p>
      {q.answer && !open && (
        <p className="talk-a">
          <b>{q.answeredBy || "답"}</b> {q.answer}
        </p>
      )}
      {open ? (
        <form
          className="talk-new"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await talk.answer(q.id, text)) setOpen(false);
          }}
        >
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={600} aria-label="답" placeholder="발표 때 이렇게 답할게요" autoFocus />
          <button type="submit" className="btn btn-sm">
            저장
          </button>
        </form>
      ) : (
        <div className="row">
          {canAnswer && (
            <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}>
              {q.answer ? "답 고치기" : "답 적기"}
            </button>
          )}
          {canDrop && (
            <button type="button" className="btn btn-sm" onClick={() => talk.drop(q.id)}>
              지우기
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/** 옆 칸: 모든 장의 질문 수. 누르면 그 장으로 */
export function TalkList({ talk, slides, pick }: { talk: Talk; slides: { id: string; title: string }[]; pick: (id: string) => void }) {
  if (!talk.list.length) return null;
  const left = talk.list.filter((q) => !q.answer).length;
  const by = new Map<string, TalkQuestion[]>();
  for (const q of talk.list) by.set(q.slide, [...(by.get(q.slide) ?? []), q]);
  return (
    <section className="ui-sheet">
      <div className="ui-sheet-head">
        <h2>
          청중 질문<span className="ui-num">{talk.list.length}</span>
        </h2>
        <span className={`ui-pill ${left ? "" : "is-ok"}`}>{left ? `답 안 한 것 ${left}` : "모두 답함"}</span>
      </div>
      <ul className="ui-list talk-sum">
        {[...by].map(([id, qs]) => {
          const n = slides.findIndex((s) => s.id === id);
          return (
            <li key={id}>
              <button type="button" disabled={n < 0} onClick={() => pick(id)}>
                <span>{n < 0 ? `없어진 장: ${qs[0].slideTitle}` : `${n + 1}장 ${slides[n].title}`}</span>
                <span>{qs.filter((q) => !q.answer).length ? `${qs.filter((q) => !q.answer).length}개 남음` : "답함"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
