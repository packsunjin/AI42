"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import Chat from "./Chat";
import { listen, streamUrl } from "@/lib/stream";
import type { ChatMessage } from "@/lib/events";

/**
 * 카톡처럼 떠 있는 모둠 채팅. 오른쪽 아래 단추를 누르면 옆(휴대폰은 아래)에 열린다. 닫혀 있을 때 온 말은 숫자로.
 * docked: 모둠 화면처럼 넓은 화면에서는 옆에 늘 펴 두고, 휴대폰에서만 단추로 연다.
 */
export default function ChatDock({
  teamId,
  docId,
  meId,
  initial,
  names,
  readOnly = false,
  docked = false,
}: {
  teamId: number;
  docId?: number;
  meId: number;
  initial: ChatMessage[];
  names: string[];
  readOnly?: boolean;
  docked?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const pane = useRef<HTMLDivElement>(null);
  const shown = useRef(false);
  useEffect(() => {
    // 넓은 화면에 펴 둔 채팅은 늘 보이는 것
    const wide = matchMedia("(min-width: 1100px)");
    shown.current = open || (docked && wide.matches);
  }, [open, docked]);
  useEffect(
    () =>
      listen(streamUrl(teamId, docId), (ev) => {
        if (ev.type === "message" && ev.message.user_id !== meId && !shown.current) setUnread((n) => n + 1);
      }),
    [teamId, docId, meId],
  );
  useEffect(() => {
    // 알림의 "#chat" 주소로 오면 바로 연다 (넓은 화면에 펴 둔 채팅은 이미 보인다)
    const go = () => {
      if (location.hash !== "#chat" || (docked && matchMedia("(min-width: 1100px)").matches)) return;
      setOpen(true);
      setUnread(0);
    };
    go();
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, [docked]);
  const fab = useRef<HTMLButtonElement>(null);
  // Esc 로 닫고 채팅 단추로 돌아간다
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".mention-pick")) return;
      setOpen(false);
      fab.current?.focus();
    };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [open]);
  function toggle() {
    setOpen((o) => !o);
    setUnread(0);
    // 열면 맨 아래 말부터, 쓰는 칸에 바로
    requestAnimationFrame(() => {
      pane.current?.querySelector(".chat-log")?.scrollTo({ top: 1e9 });
      if (!open) pane.current?.querySelector("textarea")?.focus({ preventScroll: true });
    });
  }
  return (
    <div className={open ? "chat-dock open" : "chat-dock"} data-docked={docked || undefined}>
      <div className="chat-pane" ref={pane} role={docked ? undefined : "dialog"} aria-label="모둠 채팅">
        <button type="button" className="chat-close" aria-label="채팅 닫기" onClick={toggle}>
          <X size={20} aria-hidden />
        </button>
        <Chat teamId={teamId} docId={docId} meId={meId} initial={initial} readOnly={readOnly} names={names} refresh={!docId} />
      </div>
      <button ref={fab} type="button" className="chat-fab" aria-expanded={open} onClick={toggle} title="채팅">
        <MessageCircle size={22} aria-hidden />
        <span>채팅</span>
        {unread > 0 && <b aria-label={`새 메시지 ${unread}개`}>{unread > 99 ? "99+" : unread}</b>}
      </button>
    </div>
  );
}
