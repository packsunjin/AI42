"use client";

import { scrub } from "./learnPii";
import type { LearnSample } from "./learnTypes";

/*
 * 브라우저 쪽 학습 고리. 켠 사람만 보낸다. 보내기 전에 이 기기에서 이름·학교·연락처를 가린다.
 * 아직 묻지 않았으면 마지막 하나만 들고 있다가 "보내기"를 누르면 보낸다.
 */

type State = { on: boolean; asked: boolean };
const ASKED = "geuljari-learn-asked";
let state: Promise<State> | null = null;
let pending: LearnSample | null = null;
const subs = new Set<(s: State) => void>();

export function learnState(): Promise<State> {
  state ??= fetch("/api/learn")
    .then((r) => (r.ok ? r.json() : { on: false, asked: true }))
    .then((s: State) => ({ on: s.on, asked: s.asked || localStorage.getItem(ASKED) === "1" }))
    .catch(() => ({ on: false, asked: true }));
  return state;
}
export const onLearn = (f: (s: State) => void) => (subs.add(f), () => void subs.delete(f));

function post(x: LearnSample) {
  void fetch("/api/learn/sample", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x), keepalive: true }).catch(() => {});
}

/** 켜기·끄기. 끄면 서버가 보낸 것을 바로 지운다 */
export async function setLearn(on: boolean): Promise<boolean> {
  localStorage.setItem(ASKED, "1");
  const r = await fetch("/api/learn", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ on }) }).catch(() => null);
  const s = { on: !!r?.ok && on, asked: true };
  state = Promise.resolve(s);
  if (s.on && pending) post(pending);
  pending = null;
  subs.forEach((f) => f(s));
  return !!r?.ok;
}

/** 표본 하나. names: 모둠 사람(선생님 포함)과 내 이름 */
export async function sendLearn(x: LearnSample, names: string[]) {
  const c = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === "string" && k !== "kind" && k !== "choice" ? scrub(v.slice(0, 300), names) : v])) as LearnSample;
  const s = await learnState();
  if (s.on) post(c);
  else if (!s.asked) pending = c;
}
