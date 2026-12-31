"use client";

import { useCallback, useEffect, useState } from "react";
import Time from "./Time";
import Fold from "./Fold";
import { DemoNote, useDemo } from "./Demo";

type Comment = {
  id: number;
  user_name: string;
  quote: string;
  body: string;
  resolved: number;
  via_ai: number;
  teacher?: number;
  created_at: string;
};

/** 문서 댓글. 문서에서 글을 드래그해 두면 그 부분을 인용해서 단다. version 이 바뀌면 다시 불러온다. */
export default function Comments({
  docId,
  quote,
  clearQuote,
  version,
  readOnly = false,
  canComment = !readOnly,
  open = false,
}: {
  docId: number;
  quote: string;
  clearQuote: () => void;
  version: number;
  readOnly?: boolean;
  /** 선생님은 고칠 수 없지만 피드백 댓글은 단다 */
  canComment?: boolean;
  /** 펼쳐 두기 (선생님). 아니면 댓글이 있거나 글을 골랐을 때 펼친다 */
  open?: boolean;
}) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const demo = useDemo(); // 둘러보기: 댓글 칸 대신 한 줄
  const url = `/api/docs/${docId}/comments`;

  const load = useCallback(async () => {
    const res = await fetch(url).catch(() => null); // 인터넷이 끊겼으면 다음에
    if (res?.ok) setComments((await res.json()).comments);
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
    if (!res.ok) return setError((await res.json().catch(() => ({}))).error ?? "댓글을 남기지 못했어요. 잠깐 뒤에 다시 눌러 주세요.");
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
    <Fold id="comments" want={open || comments.length > 0 || !!quote} title={<h2>댓글{comments.length > 0 && <span className="ui-num">{comments.filter((c) => !c.resolved).length}</span>}</h2>}>
      {comments.length === 0 && (
        <p className="ui-empty">댓글이 없어요</p>
      )}
      <ul className="comments">
        {comments.map((c) => (
          <li key={c.id} className={c.resolved ? "done" : ""}>
            <div className="row">
              <b>
                {c.user_name}
                {c.via_ai ? "의 AI" : ""}
              </b>
              {c.via_ai ? <span className="badge badge-ai">AI</span> : null}
              {c.teacher ? <span className="badge badge-teacher">선생님</span> : null}
              <small>
                <Time value={c.created_at} />
              </small>
              <span className="spacer" />
              {!readOnly && (
                <button type="button" className="btn-sm" onClick={() => toggle(c)}>
                  {c.resolved ? "다시 열기" : "해결"}
                </button>
              )}
            </div>
            {c.quote && <blockquote>“{c.quote}”</blockquote>}
            <div style={{ whiteSpace: "pre-wrap" }}>{c.resolved ? <s>{c.body}</s> : c.body}</div>
          </li>
        ))}
      </ul>
      {canComment && demo && <DemoNote />}
      {canComment && !demo && (
        <form onSubmit={send} className="stack" style={{ gap: 8 }}>
          {quote && (
            <blockquote className="row">
              <span className="grow">인용: “{quote}”</span>
              <button type="button" className="btn-sm btn-ghost" onClick={clearQuote}>
                인용 빼기
              </button>
            </blockquote>
          )}
          <textarea
            aria-label="댓글"
            placeholder="댓글, @이름으로 부르기"
            value={body}
            maxLength={2000}
            onChange={(e) => setBody(e.target.value)}
          />
          <button type="submit" disabled={!body.trim()}>
            댓글 달기
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </Fold>
  );
}
