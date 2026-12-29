"use client";

import { useEffect, useState } from "react";
import RoomCode from "./RoomCode";
import { secondsOf } from "@/lib/brief";
import type { Deck } from "@/lib/deck";
import { listen, streamUrl } from "@/lib/stream";
import { clock, sayTime, useAwake, useSeconds, useShow } from "@/lib/useShow";

/** 폰 리모컨: 대본과 시간을 보면서 큰 버튼으로 넘긴다. 모둠원 폰에서도 같은 장이 보인다 */
export default function Remote({ docId, teamId, start, me, readOnly }: { docId: number; teamId: number; start: Deck; me: string; readOnly: boolean }) {
  const [deck, setDeck] = useState(start);
  const { n, start: began, ok, go, run } = useShow({ url: `/api/docs/${docId}/show`, stream: streamUrl(teamId, docId), docId });
  const seconds = useSeconds(began);
  useAwake();
  useEffect(
    () =>
      listen(streamUrl(teamId, docId), async (e) => {
        if (e.type !== "deck" || e.docId !== docId) return;
        const res = await fetch(`/api/docs/${docId}/deck`).catch(() => null);
        const got = res?.ok && (await res.json()).deck;
        if (got) setDeck(got);
      }),
    [docId, teamId],
  );
  const { slides } = deck;
  const at = Math.min(n, slides.length - 1);
  const [s, next] = [slides[at], slides[at + 1]];
  const goal = deck.minutes * 60;
  // 지금 장까지의 대본대로라면 몇 초여야 하는지
  const plan = slides.slice(0, at).reduce((t, x) => t + secondsOf(x.script) + 2, 0);
  const total = slides.reduce((t, x) => t + secondsOf(x.script) + 2, 0);
  const late = began === null ? 0 : seconds - (plan * Math.max(1, goal / Math.max(1, total)));
  const move = (to: number) => {
    navigator.vibrate?.(12);
    go(to);
  };
  if (!s) return <p className="ui-sheet ui-empty">장이 없어요.</p>;
  return (
    <div className="remote">
      <div className="remote-top">
        <p className={seconds > goal ? "over" : ""}>
          <b>{clock(seconds)}</b> / {clock(goal)}
        </p>
        <p>
          {at + 1} / {slides.length}
        </p>
        {!readOnly && (
          <button type="button" className="btn btn-sm" onClick={() => run(began === null)}>
            {began === null ? "시작" : "처음으로"}
          </button>
        )}
      </div>
      {!ok && <p role="alert">인터넷이 끊겨 큰 화면이 안 넘어갔어요. 노트북에서 넘겨 주세요.</p>}
      <section className="ui-sheet">
        <h2>{s.title}</h2>
        {(s.who || late > 25) && (
          <p className="remote-who">
            {s.who && <span className={`ui-pill${s.who === me ? " is-hl" : ""}`}>{s.who === me ? "내 차례" : `${s.who} 차례`}</span>}
            {late > 25 && <span className="ui-pill is-red">{sayTime(late)} 늦음</span>}
          </p>
        )}
        <p className="remote-script">{s.script || s.lines.join("\n") || "대본 없음"}</p>
      </section>
      {next && (
        <p className="remote-next">
          다음: {next.title}
          {next.who && next.who !== s.who && ` (${next.who === me ? "내 차례" : next.who})`}
        </p>
      )}
      {!readOnly && at === 0 && <RoomCode docId={docId} />}
      {!readOnly && (
        <div className="remote-keys">
          <button type="button" disabled={at === 0} onClick={() => move(at - 1)}>
            이전
          </button>
          <button type="button" className="btn-primary" disabled={!next} onClick={() => move(at + 1)}>
            다음
          </button>
        </div>
      )}
    </div>
  );
}
