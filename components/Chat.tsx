"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Time from "./Time";
import { listen, streamUrl } from "@/lib/stream";
import { removeTask, toggleTask } from "@/app/actions";
import type { ChatMessage as Message, TaskChip } from "@/lib/events";

/** "2026-12-30" → "12월 30일" */
const dayOf = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`;

export default function Chat({
  teamId,
  docId,
  meId,
  initial,
  readOnly = false,
  names = [],
  refresh = true,
}: {
  teamId: number;
  docId?: number; // 문서 화면에서는 문서 연결을 같이 쓴다
  meId: number;
  initial: Message[];
  readOnly?: boolean;
  names?: string[]; // @ 로 부를 수 있는 모둠원 (나 빼고)
  refresh?: boolean; // 목록이 바뀌면 화면을 새로 받을지 (문서 화면에서는 안 받는다)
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

  // 같은 채팅이 다시 오면 바꿔 끼운다 (아래에 붙은 할 일이 바뀌었을 때)
  const add = (m: Message) =>
    setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev.map((p) => (p.id === m.id ? m : p)) : [...prev, m]));
  /** 채팅에서 잘못 뽑힌 할 일 빼기, 끝냄 되돌리기 */
  async function undo(m: Message, t: TaskChip, made: boolean) {
    await (made ? removeTask(teamId, t.id) : toggleTask(teamId, t.id));
    add({ ...m, made: m.made?.filter((x) => x.id !== t.id), did: m.did?.filter((x) => x.id !== t.id) });
  }

  // 실시간 수신. 연결이 끊겼다 다시 붙으면 그 사이 놓친 메시지를 다시 불러온다.
  useEffect(() => {
    let first = true;
    return listen(
      streamUrl(teamId, docId),
      (ev) => {
        if (ev.type === "ready") {
          setLive(true);
          if (!first) {
            fetch(`/api/teams/${teamId}/messages`)
              .then((r) => r.json())
              .then((d) => d.messages && setMessages(d.messages));
            if (refresh) router.refresh();
          }
          first = false;
        } else if (ev.type === "message") add(ev.message);
        else if (refresh && ["files", "members", "docs"].includes(ev.type))
          router.refresh(); // 목록이 바뀜
      },
      () => setLive(false),
    );
  }, [teamId, docId, refresh, router]);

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
            {/* 이 말에서 뽑은 할 일 (lib/chatTask.ts) */}
            {m.made?.map((t) => (
              <span key={"m" + t.id} className="msg-task">
                할 일에 넣음: <b>{t.title}</b>
                {(t.who || t.due) && ` (${[t.who, t.due && `${dayOf(t.due)}까지`].filter(Boolean).join(", ")})`}
                {!readOnly && (
                  <button type="button" className="link-btn" onClick={() => undo(m, t, true)}>
                    빼기
                  </button>
                )}
              </span>
            ))}
            {m.did?.map((t) => (
              <span key={"d" + t.id} className="msg-task done">
                끝낸 일: <b>{t.title}</b>
                {!readOnly && (
                  <button type="button" className="link-btn" onClick={() => undo(m, t, false)}>
                    아직이야
                  </button>
                )}
              </span>
            ))}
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
            placeholder={names.length ? "예: 내가 결론 쓸게, @이름 자료 찾아 줘" : "예: 내가 금요일까지 결론 쓸게"}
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
