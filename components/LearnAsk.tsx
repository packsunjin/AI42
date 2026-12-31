"use client";

import { useEffect, useState } from "react";
import { learnState, onLearn, setLearn } from "@/lib/learnClient";
import "@/app/styles/consent.css";

/** 글자리 AI가 처음 다듬었을 때 한 번만 묻는다. 기본은 안 보냄 */
export default function LearnAsk() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let live = true;
    void learnState().then((s) => live && setShow(!s.asked));
    const off = onLearn(() => setShow(false));
    return () => ((live = false), off());
  }, []);
  if (!show) return null;
  return (
    <small className="learn-ask">
      이 답을 이름 빼고 글자리 AI 학습에 보낼까요?
      <button type="button" className="btn-sm" onClick={() => setLearn(true)}>
        보내기
      </button>
      <button type="button" className="btn-sm btn-quiet" onClick={() => setLearn(false)}>
        안 보내기
      </button>
      <a href="/privacy#learn">자세히</a>
    </small>
  );
}
