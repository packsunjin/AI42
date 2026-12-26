"use client";

import { useEffect } from "react";

type Held = { f: HTMLFormElement; b: HTMLButtonElement | null } | null;
type W = { __ready?: boolean; __held?: () => Held; __typed?: () => EventTarget[] };

/** 준비되기 전에 친 글을 React에 알린다. 안 알리면 React가 처음 다시 그릴 때 칸을 비운다 (채팅 칸처럼 React가 값을 쥔 칸) */
function tell(el: EventTarget) {
  const text = el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && /^(text|search|email|tel|url|password)$/.test(el.type));
  if (!text || !el.value) return;
  // React는 값이 바뀌었을 때만 onChange를 부른다: 잠깐 비웠다가 다시 넣으며 두 번 알린다
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set;
  const v = el.value;
  for (const x of ["", v]) {
    set?.call(el, x);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

/** 화면이 준비되면 알리고, 그 전에 친 글과 눌러서 붙잡아 둔 폼을 이어서 처리한다 (붙잡는 글: lib/first.ts HOLD_SUBMIT) */
export default function Ready() {
  useEffect(() => {
    const w = window as unknown as W;
    w.__ready = true;
    w.__typed?.().forEach(tell);
    const x = w.__held?.();
    if (x) setTimeout(() => (x.b ? x.b.click() : x.f.requestSubmit())); // 알린 글이 화면에 들어간 다음에 누른다
  }, []);
  return null;
}
