"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { peerFinish, peerNote } from "@/app/actions";
import { PEER_CARDS, PEER_KINDS, type PeerKind } from "@/lib/peerKinds";
import type { PeerNote, PeerSection } from "@/lib/peerRead";
import { toast } from "./Toast";

/** 친구 읽기: 한 칸씩 읽고, 카드 하나를 고르거나 직접 써서 그 칸에 의견을 남긴다. 옆으로 밀면 다음 칸 */
export default function PeerRead({ docId, teamId, me, sections, notes: first }: {
  docId: number;
  teamId: number;
  me: number;
  sections: PeerSection[];
  notes: PeerNote[];
}) {
  const key = `peer-read:${docId}:${me}`;
  const [i, setI] = useState(0);
  const [seen, setSeen] = useState<Set<number>>(() => new Set([0]));
  const [notes, setNotes] = useState(first);
  const [kind, setKind] = useState<PeerKind>("own");
  const [text, setText] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [pending, start] = useTransition();
  const touch = useRef<{ x: number; y: number } | null>(null);
  const m = sections.length;
  const sec = sections[i];

  // 읽은 칸은 이 기기에 기억한다 (다시 열어도 이어서)
  useEffect(() => {
    try {
      const saved: number[] = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (saved.length) setSeen((s) => new Set([...s, ...saved.filter((n) => n < m)]));
    } catch {}
  }, [key, m]);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify([...seen]));
    } catch {}
  }, [key, seen]);

  const go = (n: number) => {
    if (n < 0) return;
    if (n >= m) return finish();
    setI(n);
    setSeen((s) => new Set(s).add(n));
    setKind("own");
    setText("");
    window.scrollTo({ top: 0 });
  };

  const finish = () =>
    start(async () => {
      const r = await peerFinish(docId, seen.size);
      if ("error" in r) return toast(r.error, "error");
      setDone(r.title);
      setFinished(true);
      window.scrollTo({ top: 0 });
    });

  const send = () =>
    start(async () => {
      const r = await peerNote(docId, i, sec.title, kind, text);
      if ("error" in r) return toast(r.error, "error");
      setNotes((ns) => [...ns, r.note]);
      setText("");
      setKind("own");
      toast(sec.writers.length ? `${sec.writers.map((w) => w.name).join(", ")}님에게 알렸어요.` : "의견을 남겼어요.");
    });

  // 키보드: 글 쓰는 중이 아니면 ← → 로 칸을 넘긴다
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (finished || t.closest("textarea, input")) return;
      if (e.key === "ArrowRight") go(i + 1);
      if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  if (!m)
    return (
      <div className="ui-page peer">
        <p className="ui-empty">아직 읽을 글이 없어요.</p>
        <Link href={`/teams/${teamId}`} className="btn">모둠으로</Link>
      </div>
    );

  if (finished) {
    const by = sections.map((s) => ({ title: s.title, list: notes.filter((n) => n.section === s.title) })).filter((s) => s.list.length);
    return (
      <div className="ui-page peer peer-end">
        <h2>{m}칸 중 {seen.size}칸 읽음</h2>
        <p className="peer-count">의견 {notes.length}개</p>
        {done && <p className="peer-deed">한 일에 남겼어요: {done}</p>}
        {by.length ? (
          <ul className="peer-sum">
            {by.map((s) => (
              <li key={s.title}>
                <strong>{s.title}</strong>
                <ul>
                  {s.list.map((n) => (
                    <li key={n.id}>
                      <span className={`peer-tag is-${n.kind}`}>{PEER_KINDS[n.kind]?.label ?? "의견"}</span> {n.body}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ui-empty">남긴 의견이 없어요.</p>
        )}
        <div className="peer-nav">
          <button type="button" className="btn" onClick={() => (setFinished(false), go(0))}>처음부터</button>
          <Link href={`/docs/${docId}`} className="btn">보고서 열기</Link>
          <Link href={`/teams/${teamId}`} className="btn btn-primary">모둠으로</Link>
        </div>
      </div>
    );
  }

  const mine = notes.filter((n) => n.section === sec.title);
  return (
    <div className="ui-page peer">
      <div className="peer-prog" aria-live="polite">
        <span>{seen.size}/{m}칸 읽음</span>
        <span className="ui-bar" aria-hidden>
          <i style={{ width: `${(seen.size / m) * 100}%` }} />
        </span>
        <span className="peer-at">{i + 1}번째 칸</span>
      </div>

      <article
        className="peer-sec"
        onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={(e) => {
          const t = touch.current;
          touch.current = null;
          if (!t) return;
          const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? i + 1 : i - 1);
        }}
      >
        <h2>{sec.title}</h2>
        {sec.writers.length > 0 && <p className="peer-who">{sec.writers.map((w) => w.name).join(", ")} 씀</p>}
        <div className="peer-body">{sec.body}</div>
      </article>

      {mine.length > 0 && (
        <ul className="peer-mine" aria-label="이 칸에 남긴 의견">
          {mine.map((n) => (
            <li key={n.id}>
              <span className={`peer-tag is-${n.kind}`}>{PEER_KINDS[n.kind]?.label ?? "의견"}</span> {n.body}
            </li>
          ))}
        </ul>
      )}

      <div className="peer-cards" role="group" aria-label="의견 고르기">
        {PEER_CARDS.map((k) => (
          <button
            key={k}
            type="button"
            className={`peer-card is-${k}`}
            aria-pressed={kind === k}
            onClick={() => (setKind(k), setText(PEER_KINDS[k].prompt))}
          >
            <b>{PEER_KINDS[k].label}</b>
            <span>{PEER_KINDS[k].prompt}</span>
          </button>
        ))}
      </div>
      <form
        className="peer-write"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) send();
        }}
      >
        <textarea
          aria-label="친구에게 남길 의견"
          value={text}
          maxLength={500}
          rows={2}
          placeholder="직접 써도 돼요"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={pending || !text.trim()}>
          남기기
        </button>
      </form>

      <div className="peer-nav">
        <button type="button" className="btn" onClick={() => go(i - 1)} disabled={i === 0 || pending}>
          이전 칸
        </button>
        <button type="button" className="btn btn-primary" onClick={() => go(i + 1)} disabled={pending}>
          {i === m - 1 ? "다 읽음" : "다음 칸"}
        </button>
      </div>
    </div>
  );
}
