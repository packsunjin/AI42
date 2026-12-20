"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Time from "./Time";
import { listen, streamUrl } from "@/lib/stream";

type Message = {
  id: number;
  user_id: number;
  user_name: string;
  body: string;
  via_ai: number;
  created_at: string;
};

export default function Chat({
  teamId,
  meId,
  initial,
  readOnly = false,
}: {
  teamId: number;
  meId: number;
  initial: Message[];
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  const add = (m: Message) =>
    setMessages((prev) =>
      prev.some((p) => p.id === m.id) ? prev : [...prev, m],
    );

  // 실시간 수신. 연결이 끊겼다 다시 붙으면 그 사이 놓친 메시지를 다시 불러온다.
  useEffect(() => {
    let first = true;
    return listen(
      streamUrl(teamId),
      (ev) => {
        if (ev.type === "ready") {
          setLive(true);
          if (!first) {
            fetch(`/api/teams/${teamId}/messages`)
              .then((r) => r.json())
              .then((d) => d.messages && setMessages(d.messages));
            router.refresh();
          }
          first = false;
        } else if (ev.type === "message") add(ev.message);
        else if (["files", "members", "docs"].includes(ev.type))
          router.refresh(); // 목록이 바뀜
      },
      () => setLive(false),
    );
  }, [teamId, router]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setError("");
    const res = await fetch(`/api/teams/${teamId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error ?? "전송 실패");
    add(data.message);
    setText("");
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>모둠 채팅</h2>
        <span className="badge">
          <span className={live ? "dot on" : "dot"} />{" "}
          {live ? "실시간 연결됨" : "연결 중"}
        </span>
      </div>
      <div ref={logRef} className="chat-log">
        {messages.length === 0 && (
          <p className="empty">메시지가 없어요. 먼저 인사해 보세요!</p>
        )}
        {messages.map((m) => (
          <p
            key={m.id}
            className={
              "msg" +
              (m.user_id === meId && !m.via_ai ? " mine" : "") +
              (m.via_ai ? " ai" : "")
            }
          >
            <span className="who">
              {m.user_id === meId ? "나" : m.user_name}
              {m.via_ai ? "의 AI" : ""}
              <small>
                <Time value={m.created_at} />
              </small>
            </span>
            <span className="bubble">{m.body}</span>
          </p>
        ))}
      </div>
      {!readOnly && (
        <form onSubmit={send} className="composer">
          <textarea
            aria-label="메시지"
            placeholder="메시지 입력 (Enter 전송)"
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter 전송, Shift+Enter 줄바꿈 (한글 조합 중에는 무시)
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button type="submit">보내기</button>
        </form>
      )}
      {error && <p role="alert">⚠ {error}</p>}
    </section>
  );
}
