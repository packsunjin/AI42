"use client";

import { useEffect, useRef, useState } from "react";
import HeadIcon from "./HeadIcon";
import { MessageCircle } from "lucide-react";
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
  names = [],
}: {
  teamId: number;
  meId: number;
  initial: Message[];
  readOnly?: boolean;
  names?: string[]; // @ 로 부를 수 있는 모둠원 (나 빼고)
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  // 글 끝이 "@김" 처럼 끝나면 부를 사람 고르기를 띄운다
  const at = /(^|\s)@([^\s@]*)$/.exec(text);
  const picks = at ? [...names, "모두"].filter((n) => n.startsWith(at[2])).slice(0, 6) : [];
  const pick = (n: string) => {
    setText((t) => t.replace(/@([^\s@]*)$/, "@" + n + " "));
    boxRef.current?.focus();
  };
  const mentionRe = names.length
    ? new RegExp(`(@(?:${[...names, "모두"].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}))`, "g")
    : null;
  const render = (body: string) =>
    mentionRe ? body.split(mentionRe).map((part, i) => (i % 2 ? <b key={i} className="mention">{part}</b> : part)) : body;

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
        <h2><HeadIcon icon={MessageCircle} color="#14c38e" />모둠 채팅</h2>
        <span className="badge">
          <span className={live ? "dot on" : "dot"} />{" "}
          {live ? "실시간 연결됨" : "연결 중"}
        </span>
      </div>
      <div ref={logRef} className="chat-log">
        {messages.length === 0 && (
          <p className="empty">{readOnly ? "아직 채팅이 없어요." : "메시지가 없어요. 먼저 인사해 보세요!"}</p>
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
            <span className="bubble">{render(m.body)}</span>
          </p>
        ))}
      </div>
      {!readOnly && (
        <form onSubmit={send} className="composer">
          {picks.length > 0 && (
            <div className="mention-pick" role="listbox" aria-label="부를 사람">
              {picks.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="option"
                  aria-selected={false}
                  className="btn-sm"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(n)}
                >
                  @{n}
                </button>
              ))}
            </div>
          )}
          <textarea
            ref={boxRef}
            aria-label="메시지"
            placeholder={names.length ? "메시지 (@이름 부르기)" : "메시지 입력 (Enter 전송)"}
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter 전송, Shift+Enter 줄바꿈 (한글 조합 중에는 무시)
              if (e.key === "Tab" && picks.length) {
                e.preventDefault();
                pick(picks[0]);
                return;
              }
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
