"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import SlideView from "./SlideView";
import { secondsOf } from "@/lib/brief";
import { clock, sayTime, useAwake, useSeconds } from "@/lib/useShow";
import type { Slides } from "@/lib/useSlidePics";

/**
 * 전체 화면 발표. 넘기기: 화살표, 스페이스, 발표용 리모컨(PageUp/PageDown), 누르기, 밀기.
 * practice 면 아래에 대본과 시간이 나오고, 끝나면 장마다 걸린 시간을 알려 준다.
 */
export default function Show({ of, n, go, close, practice, target = 0 }: { of: Slides; n: number; go: (n: number) => void; close?: () => void; practice?: boolean; target?: number }) {
  const { laid } = of;
  const total = laid.length;
  const at = Math.min(n, total - 1);
  const box = useRef<HTMLDivElement>(null);
  const [old, setOld] = useState<{ i: number; way: "next" | "back" } | null>(null);
  const [idle, setIdle] = useState(false);
  const [dark, setDark] = useState(false); // B 키: 화면 잠깐 끄기
  const [start] = useState(() => Date.now());
  const [spent, setSpent] = useState<number[]>([]);
  const [report, setReport] = useState(false);
  const seconds = useSeconds(practice && !report ? start : null);
  useAwake();

  // 장이 바뀌면 앞 장을 잠깐 같이 그려서 이어지게 한다
  const seen = useRef(at);
  const since = useRef(start);
  useEffect(() => {
    if (seen.current === at) return;
    const from = seen.current;
    setOld({ i: from, way: at > from ? "next" : "back" });
    const took = (Date.now() - since.current) / 1000;
    setSpent((s) => Object.assign([...s], { [from]: (s[from] ?? 0) + took }));
    since.current = Date.now();
    seen.current = at;
    const t = setTimeout(() => setOld(null), 700);
    return () => clearTimeout(t);
  }, [at]);

  const move = useRef((_: number) => {});
  move.current = (by) => {
    setDark(false);
    if (report) return;
    if (at + by >= total && practice) {
      setSpent((s) => Object.assign([...s], { [at]: (s[at] ?? 0) + (Date.now() - since.current) / 1000 }));
      return setReport(true);
    }
    go(Math.max(0, Math.min(total - 1, at + by)));
  };
  const leave = useRef(() => {});
  leave.current = () => {
    // 전체 화면을 다 나온 다음에 닫는다. 먼저 닫으면 늦게 온 신호가 바로 다시 연 발표까지 닫는다
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => close?.());
    else close?.();
  };

  useEffect(() => {
    const el = box.current!;
    let typed = "";
    const key = (e: KeyboardEvent) => {
      const k = e.key;
      if (/^\d$/.test(k)) typed += k;
      else if (k === "Enter" && typed) {
        go(Math.max(0, Math.min(total - 1, Number(typed) - 1)));
        typed = "";
      } else if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter", "n"].includes(k)) move.current(1);
      else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace", "p"].includes(k)) move.current(-1);
      else if (k === "Home") go(0);
      else if (k === "End") go(total - 1);
      else if (k === "b" || k === ".") setDark((d) => !d);
      else if (k === "Escape") leave.current();
      else return;
      e.preventDefault();
    };
    let timer = 0;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 2600);
    };
    let x0: number | null = null;
    const down = (e: TouchEvent) => (x0 = e.touches[0].clientX);
    const up = (e: TouchEvent) => {
      const dx = x0 === null ? 0 : e.changedTouches[0].clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 50) {
        move.current(dx < 0 ? 1 : -1);
        e.preventDefault();
      }
    };
    const full = () => !document.fullscreenElement && leave.current(); // Esc 로 전체 화면을 나오면 같이 닫는다
    wake();
    addEventListener("keydown", key);
    addEventListener("pointermove", wake);
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchend", up);
    document.addEventListener("fullscreenchange", full);
    const scroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    if (close && !document.fullscreenElement) void el.requestFullscreen?.().catch(() => {});
    el.focus();
    return () => {
      clearTimeout(timer);
      removeEventListener("keydown", key);
      removeEventListener("pointermove", wake);
      el.removeEventListener("touchstart", down);
      el.removeEventListener("touchend", up);
      document.removeEventListener("fullscreenchange", full);
      document.documentElement.style.overflow = scroll;
    };
  }, [go, total]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = spent.reduce((a, b) => a + (b || 0), 0);
  const over = all - target;
  return createPortal(
    <div ref={box} className={`talk${idle ? " talk-idle" : ""}${practice ? " talk-practice" : ""}`} tabIndex={-1} role="dialog" aria-label="발표 화면">
      {report ? (
        <Report of={of} spent={spent} all={all} over={over} target={target} close={() => leave.current()} />
      ) : (
        <>
          <div className="talk-stage" onClick={(e) => move.current(e.clientX < innerWidth / 3 ? -1 : 1)}>
            {old && laid[old.i] && (
              <div key={`old${old.i}`} className={`talk-page talk-out-${old.way}`} aria-hidden>
                <SlideView of={of} laid={laid[old.i]} />
              </div>
            )}
            <div key={at} className={`talk-page${old ? ` talk-in-${old.way}` : ""}`}>
              <SlideView of={of} laid={laid[at]} live />
            </div>
            {of.theme.id === "sky" && <Warp turn={at} />}
            {dark && <div className="talk-dark" />}
          </div>
          <p className="sr-only" aria-live="polite">{`${at + 1}장, ${laid[at].slide.title}`}</p>
          {practice && (
            <div className="talk-script">
              <p className="talk-time">
                <b>{clock(seconds)}</b> / {clock(target)}
                {laid[at].slide.who && <span>{laid[at].slide.who}</span>}
              </p>
              <p>{laid[at].slide.script || "이 장에는 대본이 없어요."}</p>
            </div>
          )}
          <div className="talk-bar">
            <button type="button" className="btn btn-sm" onClick={() => move.current(-1)} disabled={at === 0}>
              이전
            </button>
            <button type="button" className="btn btn-sm" onClick={() => move.current(1)} disabled={at === total - 1 && !practice}>
              {practice && at === total - 1 ? "끝내기" : "다음"}
            </button>
            {close && (
              <button type="button" className="btn btn-sm" onClick={() => leave.current()}>
                나가기
              </button>
            )}
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}

/** 연습이 끝나고: 얼마나 걸렸고 어디가 길었는지 */
function Report({ of, spent, all, over, target, close }: { of: Slides; spent: number[]; all: number; over: number; target: number; close: () => void }) {
  const longest = Math.max(1, ...spent.map((s) => s || 0));
  const long = spent.map((s, i) => ({ i, more: (s || 0) - secondsOf(of.laid[i]?.slide.script ?? "") })).sort((a, b) => b.more - a.more)[0];
  return (
    <div className="talk-report">
      <h2>{sayTime(all)} 걸렸어요</h2>
      <p>
        {Math.abs(over) < target * 0.12 ? `목표 ${sayTime(target)}에 거의 맞아요.` : over > 0 ? `목표 ${sayTime(target)}보다 ${sayTime(over)} 길어요. 막대가 가장 긴 장의 대본부터 줄여 보세요.` : `목표 ${sayTime(target)}보다 ${sayTime(-over)} 짧아요. 숫자나 그래프를 보여 주는 장에서 한 문장씩 더 말해 보세요.`}
        {long && long.more > 8 && ` ${long.i + 1}장은 대본보다 ${sayTime(long.more)} 더 걸렸어요.`}
      </p>
      <ol>
        {of.laid.map((l, i) => (
          <li key={l.slide.id}>
            <span>{l.slide.title}</span>
            <i style={{ width: `${((spent[i] || 0) / longest) * 100}%` }} />
            <b>{sayTime(spent[i] || 0)}</b>
          </li>
        ))}
      </ol>
      <button type="button" className="btn btn-primary" onClick={close} autoFocus>
        닫기
      </button>
    </div>
  );
}

/** 하늘 바탕에서 장을 넘기면 별 사이를 지나간다 */
function Warp({ turn }: { turn: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const past = useRef(turn);
  useEffect(() => {
    const way = turn - past.current;
    past.current = turn;
    if (!way || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current!;
    const c = el.getContext("2d")!;
    const [w, h] = [(el.width = el.clientWidth), (el.height = el.clientHeight)];
    const stars = Array.from({ length: 260 }, () => ({ a: Math.random() * 7, r: 0.04 + Math.random() * 0.9, v: 0.5 + Math.random() * 1.5 }));
    const t0 = performance.now();
    let raf = 0;
    const draw = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      c.clearRect(0, 0, w, h);
      if (k >= 1) return;
      const rush = Math.sin(k * Math.PI);
      c.lineCap = "round";
      for (const s of stars) {
        const far = (d: number) => (way > 0 ? s.r + d * s.v : s.r + (1 - d) * s.v) * w * 0.55;
        const [r1, r2] = [far(k), far(Math.max(0, k - 0.09 * rush))];
        c.strokeStyle = `rgba(200,213,255,${0.75 * rush})`;
        c.lineWidth = 0.8 + s.v;
        c.beginPath();
        c.moveTo(w / 2 + Math.cos(s.a) * r1, h / 2 + Math.sin(s.a) * r1);
        c.lineTo(w / 2 + Math.cos(s.a) * r2, h / 2 + Math.sin(s.a) * r2);
        c.stroke();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      c.clearRect(0, 0, w, h);
    };
  }, [turn]);
  return <canvas ref={ref} className="talk-warp" aria-hidden />;
}
