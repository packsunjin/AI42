"use client";

import { useEffect, useRef, useState } from "react";

/** 브라우저가 가진 "말을 글로" 기능. 타입이 아직 표준에 없어서 쓰는 것만 적는다 */
type Listener = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start(): void;
  abort(): void;
};
const maker = () => {
  const w = window as unknown as Record<string, (new () => Listener) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
const FAIL: Record<string, string> = {
  "not-allowed": "마이크를 쓸 수 없어요. 브라우저에서 마이크를 허용하거나 글로 적어 주세요.",
  "service-not-allowed": "이 브라우저는 말을 글로 못 바꿔요. 크롬이나 사파리로 열거나 글로 적어 주세요.",
  "audio-capture": "마이크를 못 찾았어요. 글로 적어 주세요.",
  network: "말을 글로 바꾸려면 인터넷이 있어야 해요.",
};

/**
 * 말로 적기. 누르면 듣기 시작하고 다시 누를 때까지 듣는다. 말한 것은 적혀 있던 글 뒤에 붙는다.
 * 소리는 브라우저가 글로 바꾸고 우리 서버로는 오지 않는다. 못 하는 브라우저면 can 이 false.
 */
export function useVoice(text: string, setText: (s: string) => void) {
  const [can, setCan] = useState(false);
  const [on, setOn] = useState(false);
  const [error, setError] = useState("");
  const ear = useRef<Listener | null>(null);
  const now = useRef(text);
  now.current = text;
  const put = useRef(setText);
  put.current = setText;
  const skip = useRef(false); // 다시 듣기 시작할 때까지 앞 질문에 하던 말은 버린다

  function stop() {
    const r = ear.current;
    ear.current = null;
    r?.abort();
    setOn(false);
  }
  function start() {
    const Make = maker();
    if (!Make) return;
    const r = (ear.current = new Make());
    let base = "";
    const begin = () => {
      if (ear.current !== r) return;
      base = now.current.trim();
      skip.current = false;
      try {
        r.start();
      } catch {
        stop();
      }
    };
    r.lang = "ko-KR";
    r.interimResults = true;
    r.continuous = !/Android/i.test(navigator.userAgent); // 안드로이드는 이어 듣기를 켜면 같은 말이 두 번 적힌다
    r.onresult = (e) => ear.current === r && !skip.current && put.current([base, ...Array.from(e.results, (x) => x[0].transcript.trim())].filter(Boolean).join(" "));
    r.onerror = (e) => {
      if (!FAIL[e.error]) return; // 잠깐 조용한 것은 괜찮다
      setError(FAIL[e.error]);
      stop();
    };
    r.onend = () => setTimeout(begin, 150); // 말을 멈추면 브라우저가 끊는다. 다시 듣는다
    setError("");
    setOn(true);
    begin();
  }
  useEffect(() => {
    setCan(!!maker());
    return () => {
      ear.current?.abort();
      ear.current = null;
    };
  }, []);
  /** 질문이 바뀌었을 때: 계속 듣되 새 칸에 처음부터 적는다 */
  function again() {
    if (!ear.current) return;
    skip.current = true;
    ear.current.abort(); // 끊기면 onend 에서 다시 듣는다
  }
  return { can, on, error, stop, again, toggle: () => (on ? stop() : start()) };
}

/** 소리 내어 읽기 */
export function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const say = new SpeechSynthesisUtterance(text.replace(/[‘’“”…]/g, " "));
  say.lang = "ko-KR";
  speechSynthesis.speak(say);
}
