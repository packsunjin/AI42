"use client";

import { useEffect, useRef, useState } from "react";

/** 화면 아래 가운데에 잠깐 뜨는 한 줄 (복사했어요, 저장했어요, 안 됐어요). 어디서든 toast("...") */
type Kind = "ok" | "error";
const EV = "geuljari-toast";

export function toast(msg: string, kind: Kind = "ok") {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EV, { detail: { msg, kind } }));
}

export default function Toast() {
  const [now, setNow] = useState<{ msg: string; kind: Kind; n: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const { msg, kind } = (e as CustomEvent<{ msg: string; kind: Kind }>).detail;
      setNow({ msg, kind, n: ++n });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setNow(null), kind === "error" ? 5000 : 2500);
    };
    addEventListener(EV, on);
    return () => {
      removeEventListener(EV, on);
      clearTimeout(timer.current);
    };
  }, []);
  // 읽어 주는 칸은 늘 있어야 새 말을 읽는다
  return (
    <div className="ui-toast-at" role="status" aria-live="polite">
      {now && (
        <p key={now.n} className={now.kind === "error" ? "ui-toast is-error" : "ui-toast"}>
          {now.msg}
        </p>
      )}
    </div>
  );
}
