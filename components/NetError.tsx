"use client";

import { useEffect, useState } from "react";

/** 인터넷이 끊긴 채 단추를 눌러서 못 한 일이 있으면 알려 준다 (어디서 놓친 fetch 오류든) */
export default function NetError() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const seen = (e: PromiseRejectionEvent) => {
      if (!(e.reason instanceof TypeError) || !/fetch|load failed|network/i.test(e.reason.message)) return;
      e.preventDefault();
      setOn(true);
      clearTimeout(t);
      t = setTimeout(() => setOn(false), 5000);
    };
    addEventListener("unhandledrejection", seen);
    return () => (removeEventListener("unhandledrejection", seen), clearTimeout(t));
  }, []);
  return on ? <p className="banner net-error" role="alert">인터넷이 끊겨서 못 했어요. 인터넷이 되면 다시 해 주세요.</p> : null;
}
