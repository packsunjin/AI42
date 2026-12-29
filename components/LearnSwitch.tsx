"use client";

import { useEffect, useState } from "react";
import { learnState, setLearn } from "@/lib/learnClient";

/** 내 계정(/me)의 한 줄: 글자리 AI 학습에 보내기. 끄면 보낸 것도 지운다 */
export default function LearnSwitch() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => void learnState().then((s) => setOn(s.on)), []);
  if (on === null) return null;
  async function flip() {
    setBusy(true);
    if (await setLearn(!on)) setOn(!on);
    setBusy(false);
  }
  return (
    <li className="ui-row">
      <span className="ui-row-main">
        <a className="ui-row-title" href="/privacy#learn">
          글자리 AI 학습에 내 답 보내기
        </a>
      </span>
      <button type="button" className={on ? "btn-sm btn-quiet" : "btn-sm"} onClick={flip} disabled={busy} aria-pressed={on}>
        {on ? "끄기" : "켜기"}
      </button>
    </li>
  );
}
