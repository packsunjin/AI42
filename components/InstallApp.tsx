"use client";

import { useEffect, useState } from "react";

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const NO = "geuljari-install-no";

/** 앱으로 설치: 안드로이드·컴퓨터 크롬은 단추로, 아이폰·아이패드는 홈 화면에 추가하는 방법을 알려 준다 */
export default function InstallApp() {
  const [ev, setEv] = useState<Prompt | null>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const app = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    if (app || localStorage.getItem(NO) || /(?:^|; )shared=1/.test(document.cookie)) return;
    setShow(true);
    const ua = navigator.userAgent;
    setIos(/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1));
    const on = (e: Event) => (e.preventDefault(), setEv(e as Prompt));
    const done = () => setShow(false);
    addEventListener("beforeinstallprompt", on);
    addEventListener("appinstalled", done);
    return () => (removeEventListener("beforeinstallprompt", on), removeEventListener("appinstalled", done));
  }, []);
  if (!show || (!ev && !ios)) return null;

  return (
    <section className="ui-banner install" aria-label="앱으로 설치">
      <span>{ev ? "글자리 앱 설치" : "공유 단추에서 '홈 화면에 추가'"}</span>
      {ev && (
        <button
          type="button"
          className="btn-sm btn-primary"
          onClick={async () => {
            await ev.prompt();
            if ((await ev.userChoice).outcome === "accepted") setShow(false);
            setEv(null);
          }}
        >
          설치
        </button>
      )}
      <button type="button" className="btn-sm btn-ghost" onClick={() => (localStorage.setItem(NO, "1"), setShow(false))}>
        닫기
      </button>
    </section>
  );
}
