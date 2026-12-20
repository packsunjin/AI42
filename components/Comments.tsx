"use client";

import { useCallback, useEffect, useState } from "react";
import Time from "./Time";

type Comment = {
  id: number;
  user_name: string;
  quote: string;
  body: string;
  resolved: number;
  via_ai: number;
  created_at: string;
};

/** 문서 댓글. 문서에서 글을 드래그해 두면 그 부분을 인용해서 단다. version 이 바뀌면 다시 불러온다. */
export default function Comments({
  docId,
  quote,
  clearQuote,
  version,
  readOnly = false,
}: {
  docId: number;
  quote: string;
  clearQuote: () => void;
  version: number;
  readOnly?: boolean;
}) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const url = `/api/docs/${docId}/comments`;

  const load = useCallback(async () => {
    const res = await fetch(url);
    if (res.ok) setComments((await res.json()).comments);
  }, [url]);

  useEffect(() => {
    load();
  }, [load, version]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body, quote }),
    });
    if (!res.ok) return setError((await res.json().catch(() => ({}))).error ?? "실패");
    setBody("");
    clearQuote();
    load();
  }

  async function toggle(c: Comment) {
    await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, resolved: !c.resolved }),
    });
    load();
  }

  return (
    <section>
      <h2>댓글 {comments.filter((c) => !c.resolved).length}개</h2>
      {comments.length === 0 && <p>댓글이 없어요. 문서에서 글을 드래그하면 그 부분에 댓글을 달 수 있어요.</p>}
      <ul>
        {comments.map((c) => (
          <li key={c.id}>
            {c.resolved ? <s>{c.body}</s> : c.body}
            {c.quote && <blockquote>“{c.quote}”</blockquote>}
            <small>
              {" "}
              — {c.user_name}
              {c.via_ai ? "의 AI" : ""}, <Time value={c.created_at} />
            </small>{" "}
            {!readOnly && (
              <button type="button" onClick={() => toggle(c)}>
                {c.resolved ? "다시 열기" : "해결"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <form onSubmit={send}>
          {quote && (
            <p>
              인용: “{quote}”{" "}
              <button type="button" onClick={clearQuote}>
                인용 빼기
              </button>
            </p>
          )}
          <textarea aria-label="댓글" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
          <button type="submit" disabled={!body.trim()}>
            댓글 달기
          </button>
        </form>
      )}
      {error && <p role="alert">⚠ {error}</p>}
    </section>
  );
}
