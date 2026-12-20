"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Time from "./Time";

type Message = { id: number; user_id: number; user_name: string; body: string; created_at: string };

export default function Chat({
  teamId,
  meId,
  initial,
}: {
  teamId: number;
  meId: number;
  initial: Message[];
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>(initial);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  const add = (m: Message) =>
    setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));

  // Live updates. EventSource reconnects by itself; on reconnect we refetch to fill any gap.
  useEffect(() => {
    const es = new EventSource(`/api/teams/${teamId}/stream`);
    let first = true;
    es.onmessage = (e) => {
      const ev = JSON.parse(e.data);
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
      else if (ev.type === "files" || ev.type === "members") router.refresh();
    };
    es.onerror = () => setLive(false);
    return () => es.close();
  }, [teamId, router]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages.length]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch(`/api/teams/${teamId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "전송 실패");
      add(data.message);
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "전송 실패");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="card chat">
      <div className="chat-head row" style={{ justifyContent: "space-between" }}>
        <h2 style={{ margin: 0 }}>팀 채팅</h2>
        <span className="muted small">{live ? "● 실시간 연결됨" : "○ 연결 중…"}</span>
      </div>
      <div className="chat-log" ref={logRef}>
        {messages.length === 0 && <p className="muted">첫 메시지를 남겨 보세요!</p>}
        {messages.map((m) => {
          const mine = m.user_id === meId;
          return (
            <div key={m.id} className={`msg${mine ? " mine" : ""}`}>
              <div className="meta">
                {mine ? "" : `${m.user_name} · `}
                <Time value={m.created_at} short />
              </div>
              <div className="bubble">{m.body}</div>
            </div>
          );
        })}
      </div>
      {error && <p className="error" style={{ margin: "0 12px" }}>{error}</p>}
      <form className="chat-form" onSubmit={send}>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="메시지 입력 (Enter 전송, Shift+Enter 줄바꿈)"
          maxLength={2000}
          aria-label="메시지"
        />
        <button type="submit" disabled={sending || !text.trim()}>보내기</button>
      </form>
    </section>
  );
}
