"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "./Toast";
import type { Draft, Kind } from "@/lib/minutes";

type Init = { id: number; day: string; body: string } | null;

/** 채팅으로 회의록: 때를 고르면 채팅에서 모은 글이 칸에 들어오고, 고쳐서 저장한다. initial 이 있으면 저장한 것 고치기 */
export default function MinutesMaker({
  teamId,
  today,
  initial,
  draft,
  save,
}: {
  teamId: number;
  today: string;
  initial: Init;
  draft: (kind: Kind, a?: string, b?: string) => Promise<Draft | { error: string }>;
  save: (id: number | null, day: string, body: string, from?: string, to?: string) => Promise<{ id: number } | { error: string }>;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind | null>(null);
  const [a, setA] = useState(today);
  const [b, setB] = useState(today);
  const [text, setText] = useState(initial?.body ?? "");
  const [day, setDay] = useState(initial?.day ?? today);
  const [range, setRange] = useState({ from: "", to: "" });
  const [note, setNote] = useState("");
  const [busy, go] = useTransition();
  const base = `/teams/${teamId}/minutes`;

  function load(k: Kind) {
    setKind(k);
    if (k === "pick") return;
    pull(k);
  }
  function pull(k: Kind) {
    go(async () => {
      const r = await draft(k, a, b);
      if ("error" in r) return setNote(r.error);
      if (!r.n) return setNote("이때 채팅이 없어요.");
      setText(r.text);
      setDay(r.day);
      setRange({ from: r.from, to: r.to });
      setNote(`채팅 ${r.n}개에서 모았어요.`);
    });
  }
  function store() {
    go(async () => {
      const r = await save(initial?.id ?? null, day, text, range.from, range.to);
      if ("error" in r) return toast(r.error, "error");
      toast("저장했어요");
      if (initial) router.refresh();
      else {
        setText("");
        setKind(null);
        setNote("");
        router.push(`${base}?m=${r.id}`);
      }
    });
  }

  const KINDS: [Kind, string][] = [
    ["today", "오늘"],
    ["last", "마지막 모임"],
    ["pick", "직접"],
  ];
  return (
    <section className="ui-sheet mtg" id="minutes" aria-labelledby="minutes-h">
      <div className="ui-sheet-head mtg-head">
        <h2 id="minutes-h">{initial ? "회의록 고치기" : "채팅으로 회의록"}</h2>
        {initial && (
          <a href={base} className="btn btn-sm">
            새로 만들기
          </a>
        )}
      </div>
      {!initial && (
        <div className="mtg-field" role="group" aria-label="언제 채팅">
          <div className="mtg-people">
            {KINDS.map(([k, label]) => (
              <button key={k} type="button" className="mtg-person" aria-pressed={kind === k} disabled={busy} onClick={() => load(k)}>
                {label}
              </button>
            ))}
          </div>
          {kind === "pick" && (
            <div className="mtg-people">
              <input type="date" aria-label="시작 날" value={a} max={today} onChange={(e) => setA(e.target.value)} />
              <input type="date" aria-label="끝 날" value={b} max={today} onChange={(e) => setB(e.target.value)} />
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => pull("pick")}>
                불러오기
              </button>
            </div>
          )}
          {note && (
            <p className="ui-meta" role="status">
              {note}
            </p>
          )}
        </div>
      )}
      {(text || initial) && (
        <>
          <label className="mtg-field">
            날짜
            <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
          <label className="mtg-field">
            회의록
            <textarea aria-label="회의록 내용" value={text} rows={16} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="mtg-people">
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || !text.trim()} onClick={store}>
              저장
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => navigator.clipboard.writeText(text).then(() => toast("복사했어요"), () => toast("복사하지 못했어요", "error"))}
            >
              복사
            </button>
          </div>
        </>
      )}
    </section>
  );
}
