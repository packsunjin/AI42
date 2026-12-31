"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "./stream";

/** 이 화면의 이름. 내가 보낸 것이 되돌아온 것인지 가린다 */
export const ME = Math.random().toString(36).slice(2, 10);

/**
 * 몇째 장을 보여 주는지. 폰 리모컨, 노트북, 교실 컴퓨터가 같은 장을 본다.
 * 인터넷이 끊겨도 이 화면에서는 그대로 넘어가고, 이어지면 다시 맞춘다.
 */
export function useShow({ url, stream, docId, on = true }: { url: string; stream: string; docId?: number; on?: boolean }) {
  const [n, setN] = useState(0);
  const [start, setStart] = useState<number | null>(null); // 시작한 때 (이 기기 시계로)
  const [ok, setOk] = useState(true);
  const now = useRef(0);
  const take = useCallback((x: { n: number; ms: number | null }) => {
    now.current = x.n;
    setN(x.n);
    setStart(x.ms === null ? null : Date.now() - x.ms);
  }, []);
  const send = useCallback(
    async (x: { n?: number; run?: boolean }) => {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...x, from: ME }) }).catch(() => null);
      setOk(!!res?.ok);
      if (!res?.ok) return;
      const got = await res.json();
      setStart(got.ms === null ? null : Date.now() - got.ms);
    },
    [url],
  );
  useEffect(() => {
    if (!on) return;
    return listen(stream, async (e) => {
      if (e.type === "show" && (docId === undefined || e.docId === docId) && e.from !== ME) take(e);
      if (e.type !== "ready") return;
      const res = await fetch(url).catch(() => null);
      if (res?.ok) take(await res.json());
    });
  }, [url, stream, docId, on, take]);
  const go = useCallback(
    (to: number) => {
      if (to === now.current) return;
      now.current = to;
      setN(to);
      void send({ n: to });
    },
    [send],
  );
  return { n, start, ok, go, run: (run: boolean) => send(run ? { run } : { run, n: 0 }).then(() => !run && take({ n: 0, ms: null })), at: now };
}

/** 1초마다 다시 그린다. 시작한 지 몇 초인지 */
export function useSeconds(start: number | null): number {
  const [, tick] = useState(0);
  useEffect(() => {
    if (start === null) return;
    const t = setInterval(() => tick((x) => x + 1), 500);
    return () => clearInterval(t);
  }, [start]);
  return start === null ? 0 : Math.max(0, Math.floor((Date.now() - start) / 1000));
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const sayTime = (s: number) => (s < 60 ? `${Math.round(s)}초` : `${Math.floor(s / 60)}분${Math.round(s % 60) ? ` ${Math.round(s % 60)}초` : ""}`);

/** 켜 둔 동안 화면이 꺼지지 않게 */
export function useAwake(on = true) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const hold = () => document.visibilityState === "visible" && navigator.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      document.removeEventListener("visibilitychange", hold);
      void lock?.release().catch(() => {});
    };
  }, [on]);
}
