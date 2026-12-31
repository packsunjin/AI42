"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Show from "./Show";
import SlideView from "./SlideView";
import type { Deck } from "@/lib/deck";
import { listen } from "@/lib/stream";
import { useShow } from "@/lib/useShow";
import { useSlides } from "@/lib/useSlidePics";

/** 교실 컴퓨터: 숫자를 넣는 칸 */
export function CodeForm({ error = "" }: { error?: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState(error);
  const [busy, setBusy] = useState(false);
  async function open(v: string) {
    setBusy(true);
    const res = await fetch(`/api/p/${v}`).catch(() => null);
    if (res?.ok) return router.push(`/p/${v}`);
    setMsg((await res?.json().catch(() => null))?.error ?? "인터넷을 확인해 주세요.");
    setBusy(false);
  }
  return (
    <form
      className="ui-sheet room-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === 6) void open(code);
      }}
    >
      <label>
        휴대폰에 뜬 숫자 여섯 자리
        <input
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          value={code}
          placeholder="000000"
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(v);
            if (v.length === 6 && !busy) void open(v);
          }}
        />
      </label>
      <button type="submit" className="btn-primary" disabled={busy || code.length !== 6}>
        {busy ? "여는 중…" : "띄우기"}
      </button>
      {msg && <p role="alert">{msg}</p>}
    </form>
  );
}

/** 교실 컴퓨터: 폰 리모컨이나 키보드로 넘긴다 */
export default function Room({ code, start, made }: { code: string; start: Deck; made: boolean }) {
  const [deck, setDeck] = useState(start);
  const [on, setOn] = useState(false);
  const show = useShow({ url: `/api/p/${code}`, stream: `/api/p/${code}/stream` });
  useEffect(
    () =>
      listen(`/api/p/${code}/stream`, async (e) => {
        if (e.type !== "deck") return;
        const res = await fetch(`/api/p/${code}`).catch(() => null);
        if (res?.ok) setDeck((await res.json()).deck);
      }),
    [code],
  );
  const of = useSlides(deck.slides, deck.theme, made, (name) => `/api/p/${code}/photo?name=${encodeURIComponent(name)}`);
  if (!of.laid.length) return <p className="ui-sheet ui-empty">장이 없어요.</p>;
  return (
    <>
      <button type="button" className="room-start" onClick={() => setOn(true)}>
        <SlideView of={of} laid={of.laid[Math.min(show.n, of.laid.length - 1)]} />
        <span className="btn btn-primary">{of.ready ? "화면 가득 띄우기" : "그림을 여는 중…"}</span>
      </button>
      {on && <Show of={of} n={show.n} go={show.go} close={() => setOn(false)} />}
    </>
  );
}
