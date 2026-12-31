"use client";

import { useCallback, useEffect, useState } from "react";

type Suggestion = {
  id: number;
  user_name: string;
  find: string;
  replace: string;
  reason: string;
  status: string;
  decider_name: string | null;
};

const STATUS: Record<string, string> = { accepted: "수락됨", rejected: "거절됨" };

/** AI가 낸 수정 제안. 사람이 수락해야 문서에 들어간다. version 이 바뀌면 다시 불러온다. */
export default function Suggestions({
  docId,
  version,
  readOnly = false,
}: {
  docId: number;
  version: number;
  readOnly?: boolean;
}) {
  const [list, setList] = useState<Suggestion[]>([]);
  const [error, setError] = useState("");
  const url = `/api/docs/${docId}/suggestions`;

  const load = useCallback(async () => {
    const res = await fetch(url).catch(() => null); // 인터넷이 끊겼으면 다음에
    if (res?.ok) setList((await res.json()).suggestions);
  }, [url]);

  useEffect(() => {
    load();
  }, [load, version]);

  async function decide(s: Suggestion, accept: boolean) {
    setError("");
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, accept }),
    });
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? "반영하지 못했어요. 새로고침한 뒤 다시 눌러 주세요.");
    load();
  }

  const pending = list.filter((s) => s.status === "pending");
  if (!list.length && !error) return null; // 제안이 없으면 칸도 없다
  return (
    <section className="card" id="suggestions">
      <h2>수정 제안<span className="ui-num">{pending.length}</span></h2>
      {list.length === 0 && <p className="ui-empty">제안이 없어요</p>}
      {error && <p role="alert">{error}</p>}
      <ol className="sugg">
        {list.map((s) => (
          <li key={s.id} className={s.status === "pending" ? "" : "done"}>
            <span className="badge badge-ai">{s.user_name}의 AI</span> {s.reason}
            <div className="diff">
              {s.find ? <del>{s.find}</del> : <i className="muted">(문서 끝에 덧붙임)</i>} → <ins>{s.replace}</ins>
            </div>
            {s.status === "pending" ? (
              readOnly ? (
                <small>대기 중</small>
              ) : (
                <div className="row">
                  <button type="button" className="btn-sm btn-primary" onClick={() => decide(s, true)}>
                    수락
                  </button>
                  <button type="button" className="btn-sm" onClick={() => decide(s, false)}>
                    거절
                  </button>
                </div>
              )
            ) : (
              <span className={s.status === "accepted" ? "badge badge-ok" : "badge"}>
                {STATUS[s.status]} ({s.decider_name})
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
