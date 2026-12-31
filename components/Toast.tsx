"use client";

import { useEffect, useRef, useState } from "react";

/** 화면 아래 가운데에 잠깐 뜨는 한 줄 (복사했어요, 저장했어요, 안 됐어요). 어디서든 toast("...") */
type Kind = "ok" | "error";
const EV = "geuljari-toast";

type Act = { label: string; run: () => void };
/** act: 한 번 누르는 단추 (되돌리기). 단추가 있으면 6초 동안 보인다 */
export function toast(msg: string, kind: Kind = "ok", act?: Act) {
  // 글 대신 { error } 가 오면 (둘러보기에서 막힌 서버 액션) 그 글을 보인다
  if (typeof msg !== "string") msg = (msg as { error?: string } | null)?.error ?? String(msg);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EV, { detail: { msg, kind, act } }));
}

export default function Toast() {
  const [now, setNow] = useState<{ msg: string; kind: Kind; act?: Act; n: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const { msg, kind, act } = (e as CustomEvent<{ msg: string; kind: Kind; act?: Act }>).detail;
      setNow({ msg, kind, act, n: ++n });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setNow(null), act ? 6000 : kind === "error" ? 5000 : 2500);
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
          {now.act && (
            <button type="button" className="ui-toast-act" onClick={() => (setNow(null), now.act!.run())}>
              {now.act.label}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
