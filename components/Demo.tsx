"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { toast } from "./Toast";

/*
 * 가입 없이 둘러보기 (lib/demo.ts). 둘러보기 로그인은 아무것도 바꿀 수 없다 (middleware.ts 가 쓰기를 403 으로 막는다).
 * 화면에서는 쓰는 칸 대신 한 줄(DemoNote)을 보이고, 그래도 남은 서버 액션은 보내기 전에 막는다 (오류 화면 대신 한 줄 알림).
 */
export const DEMO_LINE = "둘러보기에서는 볼 수만 있어요";

// 서버 액션 응답 (RSC): a 는 돌려준 값, f 는 다시 그릴 화면 (없음)
const DEMO_REPLY = `0:${JSON.stringify({ a: { error: DEMO_LINE }, f: [], b: "demo" })}\n`;
/** 둘러보기에서 막힌 서버 액션이 돌려준 값인가 (실패를 null 로 받는 곳에서 "저장 못 함" 대신 조용히 넘긴다) */
export const isDemoReply = (x: unknown) => typeof x === "object" && x !== null && (x as { error?: unknown }).error === DEMO_LINE;

const Ctx = createContext(false);
/** 둘러보기 중인가 */
export const useDemo = () => useContext(Ctx);

export function DemoNote() {
  return <p className="ui-meta demo-note">{DEMO_LINE}</p>;
}

export function DemoProvider({ demo, children }: { demo: boolean; children: React.ReactNode }) {
  useEffect(() => {
    if (!demo) return;
    // 서버 액션 폼 (React 가 action 을 javascript: 로 둔다): 보내지 않고 한 줄만. 찾기 같은 GET 폼은 그대로
    const stop = (e: Event) => {
      const f = e.target as HTMLFormElement | null;
      if (!(f instanceof HTMLFormElement) || !/^javascript:/i.test(f.getAttribute("action") ?? "")) return;
      e.preventDefault();
      e.stopPropagation();
      toast(DEMO_LINE);
    };
    // 폼 밖에서 부르는 서버 액션: 서버는 403 JSON 을 주고 React 는 그걸 화면 오류로 띄운다.
    // 보내지 않고, 액션이 { error } 를 돌려준 것처럼 바로 끝낸다 (도는 표시가 멈추고, 부른 곳은 오류 한 줄을 보인다)
    const real = window.fetch;
    window.fetch = (input, init) => {
      const h = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      if (h.has("next-action")) {
        toast(DEMO_LINE);
        return Promise.resolve(new Response(DEMO_REPLY, { headers: { "Content-Type": "text/x-component" } }));
      }
      return real(input, init);
    };
    addEventListener("submit", stop, true);
    return () => {
      removeEventListener("submit", stop, true);
      window.fetch = real;
    };
  }, [demo]);
  return (
    <Ctx.Provider value={demo}>
      {children}
      {demo && <DemoTour />}
    </Ctx.Provider>
  );
}

/* ── 처음 온 사람에게 세 군데만 짚어 준다. 끝내거나 닫으면 다시 안 뜬다 (localStorage) */
const KEY = "geuljari-demo-tour";
const STEPS: { at: RegExp; sel: string; text: string }[] = [
  { at: /^\/teams\/\d+$/, sel: 'a.ui-row-title[href^="/docs/"]', text: "보고서를 열어 보세요" },
  { at: /^\/docs\/\d+$/, sel: ".paper-tools .who-btn", text: "누가 어느 칸을 썼는지 색으로 봐요" },
  { at: /^\/docs\/\d+$/, sel: ".paper-tools .space-btn", text: "보고서 낱말을 키워드 우주로 봐요" },
];

function DemoTour() {
  const path = usePathname();
  const [step, setStep] = useState(-1); // -1: 아직 안 읽음
  const [box, setBox] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    const v = Number(localStorage.getItem(KEY) ?? 0);
    setStep(Number.isFinite(v) ? v : STEPS.length);
  }, []);

  const go = (n: number) => {
    localStorage.setItem(KEY, String(n));
    setStep(n);
  };

  const now = step >= 0 && step < STEPS.length && STEPS[step].at.test(path) ? STEPS[step] : null;

  // 짚을 곳 아래에 붙인다. 화면이 바뀌거나 늦게 그려지면 다시 잰다
  useEffect(() => {
    if (!now) return setBox(null);
    let el: Element | null = null;
    const place = () => {
      el = document.querySelector(now.sel);
      const r = el?.getBoundingClientRect();
      if (!r || !r.width) return setBox(null);
      const w = Math.min(280, innerWidth - 16);
      setBox({ top: Math.min(r.bottom + 8, innerHeight - 120), left: Math.max(8, Math.min(r.left, innerWidth - w - 8)) });
    };
    place();
    const t = setInterval(place, 800);
    const click = (e: MouseEvent) => {
      if (el && el.contains(e.target as Node)) go(step + 1);
    };
    addEventListener("resize", place);
    addEventListener("scroll", place, true);
    addEventListener("click", click, true);
    return () => {
      clearInterval(t);
      removeEventListener("resize", place);
      removeEventListener("scroll", place, true);
      removeEventListener("click", click, true);
    };
  }, [now, step]);

  if (!now || !box) return null;
  return (
    <div className="demo-tour" role="dialog" aria-label="둘러보기 안내" style={{ top: box.top, left: box.left }}>
      <span className="demo-tour-n">
        {step + 1}/{STEPS.length}
      </span>
      <p>{now.text}</p>
      <div className="row">
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => go(STEPS.length)}>
          닫기
        </button>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => go(step + 1)}>
          {step + 1 < STEPS.length ? "다음" : "끝"}
        </button>
      </div>
    </div>
  );
}
