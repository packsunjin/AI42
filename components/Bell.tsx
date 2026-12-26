"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell as BellIcon } from "lucide-react";
import Time from "./Time";
import { lazyView, nothing } from "./Later";

const PushSwitch = lazyView(() => import("./PushSwitch"), nothing); // 종을 열 때 받는다

type Item = { id: number; kind: string; body: string; read_at: string | null; created_at: string; team_name: string | null };

/** 위쪽 종: 안 읽은 알림 수. 20초마다, 창으로 돌아올 때, 모둠에서 무슨 일이 생길 때 다시 센다. */
export default function Bell({ initial }: { initial: number }) {
  const [unread, setUnread] = useState(initial);
  const [items, setItems] = useState<Item[] | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setUnread(initial), [initial]); // 서버가 다시 그리면 그 값으로

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/notifications", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      setUnread(d.unread);
      setItems(d.items);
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

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="bell" ref={box}>
      <button
        type="button"
        className="bell-btn"
        aria-label={unread ? `알림 ${unread}개 안 읽음` : "알림"}
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          load();
        }}
      >
        <BellIcon size={18} aria-hidden />
        <span className="nav-t bell-t" aria-hidden>알림</span>
        {unread > 0 && <span className="bell-count">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="bell-pop" role="dialog" aria-label="최근 알림">
          <div className="bell-head">
            <b>알림</b>
            {unread > 0 && (
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={async () => {
                  await fetch("/api/notifications", { method: "POST", body: JSON.stringify({ all: true }) });
                  load();
                }}
              >
                모두 읽음
              </button>
            )}
          </div>
          {items === null ? (
            <p className="muted">불러오는 중…</p>
          ) : items.length === 0 ? (
            <p className="muted">새 알림이 없어요. 누가 @내이름으로 부르거나 할 일 마감이 다가오면 여기에 떠요.</p>
          ) : (
            <ul>
              {items.map((n) => (
                <li key={n.id} className={n.read_at ? "" : "unread"}>
                  <a href={`/notifications/${n.id}`}>
                    <span>{n.body}</span>
                    <small>
                      {n.team_name && <>{n.team_name}, </>}
                      <Time value={n.created_at} />
                    </small>
                  </a>
                </li>
              ))}
            </ul>
          )}
          <PushSwitch />
          <Link href="/notifications" className="bell-all" onClick={() => setOpen(false)}>
            알림 모두 보기
          </Link>
        </div>
      )}
    </div>
  );
}
