"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Avatar from "./Avatar";
import Sheet from "./Sheet";
import { lazyView } from "./Later";
import { toast } from "./Toast";
import { cellAt, cellsOf, type Cell } from "@/lib/sectionClaim";
import "@/app/styles/claim.css";

const History = lazyView(() => import("./History")); // 칸 기록은 누를 때 받는다

type Here = { id: number; name: string; cell: string };
type Claim = { cell: string; id: number; name: string };
type Ask = { cell: string; name: string; pos: number };

const BEAT = 5000;
// 글을 바꾸는 이름 있는 키 (나머지 긴 이름은 화살표, F키 같은 것)
const TYPE = new Set(["Enter", "Backspace", "Delete", "Process", "Unidentified", "Spacebar"]);

/**
 * 같이 쓰기: 내가 있는 칸을 몇 초마다 알리고, 누가 어느 칸에 있는지와 맡은 칸을 받는다.
 * 남이 맡은 칸에 처음 글을 치려고 하면 한 번 묻는다 (고치기로 하면 그 칸은 다시 안 묻는다).
 */
export function useSectionClaim({ docId, meId, readOnly, ta }: { docId: number; meId: number; readOnly?: boolean; ta: React.RefObject<HTMLTextAreaElement | null> }) {
  const [here, setHere] = useState<Here[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [cur, setCur] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const curRef = useRef<string | null>(null);
  const claimsRef = useRef<Claim[]>([]);
  claimsRef.current = claims;
  const okCells = useRef(new Set<string>()); // 남의 칸이지만 고치기로 한 칸

  const send = useRef(async (cell: string | null) => {});
  send.current = async (cell) => {
    const r = await fetch(`/api/docs/${docId}/history/here`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cell }),
      keepalive: cell === null,
    }).catch(() => null);
    if (r?.ok) {
      const d = await r.json();
      setHere(d.here);
      setClaims(d.claims);
    }
  };

  // 커서가 든 칸
  useEffect(() => {
    const on = () => {
      const el = ta.current;
      if (!el || document.activeElement !== el) return;
      const c = cellAt(cellsOf(el.value), el.selectionStart);
      const key = c?.key ?? null;
      if (key !== curRef.current) {
        curRef.current = key;
        setCur(key);
        send.current(key);
      }
    };
    document.addEventListener("selectionchange", on);
    return () => document.removeEventListener("selectionchange", on);
  }, [ta]);

  // 몇 초마다 (화면이 보일 때만). 닫으면 나간다고 알린다
  useEffect(() => {
    send.current(curRef.current);
    const t = setInterval(() => document.visibilityState === "visible" && send.current(curRef.current), BEAT);
    const bye = () => send.current(null);
    addEventListener("pagehide", bye);
    return () => {
      clearInterval(t);
      removeEventListener("pagehide", bye);
      bye();
    };
  }, [docId]);

  // 남이 맡은 칸에 치기 전에 묻는다
  useEffect(() => {
    const el = ta.current;
    if (!el || readOnly) return;
    const stop = (e: Event, blur: boolean) => {
      const pos = el.selectionStart;
      const c = cellAt(cellsOf(el.value), pos);
      const owner = c && claimsRef.current.find((x) => x.cell === c.key);
      if (!c || !owner || owner.id === meId || okCells.current.has(c.key)) return;
      if (e.cancelable) e.preventDefault();
      if (blur) el.blur(); // 한글 조합이 시작되지 않게
      setAsk({ cell: c.key, name: owner.name, pos });
    };
    const key = (e: KeyboardEvent) => {
      if (e.key.length > 1 && !TYPE.has(e.key)) return; // 화살표, F키 같은 것
      if ((e.ctrlKey || e.metaKey || e.altKey) && !["v", "x", "z", "y", "Backspace", "Delete"].includes(e.key)) return;
      stop(e, true);
    };
    const input = (e: Event) => stop(e, false);
    const comp = (e: Event) => stop(e, true);
    el.addEventListener("keydown", key);
    el.addEventListener("beforeinput", input);
    el.addEventListener("compositionstart", comp);
    return () => {
      el.removeEventListener("keydown", key);
      el.removeEventListener("beforeinput", input);
      el.removeEventListener("compositionstart", comp);
    };
  }, [ta, readOnly, meId]);

  async function claim(cell: string, on: boolean, force = false) {
    const r = await fetch(`/api/docs/${docId}/history/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cell, on, force }),
    }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (!r?.ok) return toast(d?.error ?? "인터넷이 끊겼어요.", "error");
    setClaims(d.claims);
    toast(on ? `${cell} 칸을 맡았어요` : "맡기를 그만했어요");
  }

  const askBox = ask && (
    <Sheet title="남이 맡은 칸" onClose={() => setAsk(null)}>
      <div className="claim-ask">
        <p>
          <b>{ask.name}</b>님이 맡은 <b>{ask.cell}</b> 칸이에요. 고칠까요?
        </p>
        <p className="claim-ask-btns">
          <button type="button" className="btn-sm btn-ghost" onClick={() => setAsk(null)}>
            그만
          </button>
          <button
            type="button"
            className="btn-sm btn-primary"
            autoFocus
            onClick={() => {
              okCells.current.add(ask.cell);
              const at = ask.pos;
              setAsk(null);
              requestAnimationFrame(() => {
                const el = ta.current;
                el?.focus();
                el?.setSelectionRange(at, at);
              });
            }}
          >
            고치기
          </button>
        </p>
      </div>
    </Sheet>
  );

  const others = here.filter((h) => h.id !== meId).length;
  return { here, claims, cur, claim, askBox, others };
}

/** 옆 칸 "같이" 탭: 칸마다 맡은 사람, 지금 있는 사람, 맡기, 고친 기록 */
export default function SectionClaim({
  docId,
  meId,
  text,
  readOnly,
  state,
  onGo,
}: {
  docId: number;
  meId: number;
  text: string;
  readOnly?: boolean;
  state: ReturnType<typeof useSectionClaim>;
  onGo: (line: number) => void;
}) {
  const cells = useMemo(() => cellsOf(text), [text]);
  const [open, setOpen] = useState<Cell | null>(null);
  const [take, setTake] = useState<Claim | null>(null);
  if (!cells.length) return <p className="ui-empty">소제목이 생기면 칸마다 맡을 수 있어요.</p>;
  const { here, claims, cur, claim } = state;
  const mine = claims.filter((c) => c.id === meId && cells.some((x) => x.key === c.cell)).length;
  return (
    <section className="claim" aria-label="같이 쓰기">
      <p className="claim-sum ui-meta">
        {cells.length}칸 가운데 {claims.filter((c) => cells.some((x) => x.key === c.cell)).length}칸 맡음{mine ? `, 내 칸 ${mine}` : ""}
      </p>
      <ol className="ui-list claim-list">
        {cells.map((c) => {
          const owner = claims.find((x) => x.cell === c.key);
          const now = here.filter((h) => h.cell === c.key);
          return (
            <li key={c.key} className="ui-row claim-row" data-here={c.key === cur || undefined} data-mine={owner?.id === meId || undefined}>
              <span className="ui-row-main">
                <button type="button" className="claim-go ui-row-title" onClick={() => onGo(c.line)}>
                  {c.key}
                </button>
                <span className="ui-row-meta">
                  {owner ? (owner.id === meId ? "내가 맡음" : `${owner.name} 맡음`) : "맡은 사람 없음"}
                  {now.length > 0 && `, ${now.map((h) => (h.id === meId ? "나" : h.name)).join(", ")} 쓰는 중`}
                </span>
              </span>
              {now.length > 0 && (
                <span className="avatars claim-now" aria-hidden>
                  {now.slice(0, 3).map((h) => (
                    <Avatar key={h.id} name={h.name} />
                  ))}
                </span>
              )}
              <span className="ui-row-end">
                {!readOnly &&
                  (owner?.id === meId ? (
                    <button type="button" className="btn-sm btn-ghost" onClick={() => claim(c.key, false)}>
                      그만 맡기
                    </button>
                  ) : (
                    <button type="button" className="btn-sm" onClick={() => (owner ? setTake(owner) : claim(c.key, true))}>
                      맡기
                    </button>
                  ))}
                <button type="button" className="btn-sm btn-ghost" onClick={() => setOpen(c)}>
                  기록
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      {take && (
        <Sheet title="맡은 사람 바꾸기" onClose={() => setTake(null)}>
          <div className="claim-ask">
            <p>
              <b>{take.name}</b>님이 맡은 <b>{take.cell}</b> 칸이에요. 내가 맡을까요?
            </p>
            <p className="claim-ask-btns">
              <button type="button" className="btn-sm btn-ghost" onClick={() => setTake(null)}>
                그만
              </button>
              <button type="button" className="btn-sm btn-primary" autoFocus onClick={() => (claim(take.cell, true, true), setTake(null))}>
                내가 맡기
              </button>
            </p>
          </div>
        </Sheet>
      )}
      {open && <History docId={docId} cell={open.key} readOnly={readOnly} onClose={() => setOpen(null)} />}
    </section>
  );
}
