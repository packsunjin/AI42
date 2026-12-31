"use client";

import { useCallback, useEffect, useState } from "react";

/** 안 읽은 알림 수. 20초마다, 창으로 돌아올 때, 모둠에서 무슨 일이 생길 때 다시 센다 */
export function useUnread(initial: number) {
  const [unread, setUnread] = useState(initial);
  useEffect(() => setUnread(initial), [initial]); // 서버가 다시 그리면 그 값으로

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/notifications", { cache: "no-store" });
      if (r.ok) setUnread((await r.json()).unread);
    } catch {}
  }, []);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(t);
      t = setTimeout(load, 600); // 댓글·채팅이 저장된 뒤에 센다
    };
    const iv = setInterval(load, 20_000);
    const onVis = () => document.visibilityState === "visible" && load();
    window.addEventListener("modum:activity", soon);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(iv);
      clearTimeout(t);
      window.removeEventListener("modum:activity", soon);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);
  return unread;
}

/** 알림 옆 빨간 숫자 */
export default function BellCount({ n }: { n: number }) {
  return n > 0 ? <span className="bell-count">{n > 99 ? "99+" : n}</span> : null;
}
