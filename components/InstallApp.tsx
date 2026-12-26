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
    <section className="card install" aria-label="앱으로 설치">
      <p>글자리를 앱으로 설치하면 홈 화면에서 바로 열리고, 인터넷이 끊겨도 전에 연 문서를 볼 수 있어요.</p>
      {!ev && <p className="muted">공유 단추(네모에 위 화살표)를 누르고 &lsquo;홈 화면에 추가&rsquo;를 고르세요.</p>}
      <div className="row">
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
            앱으로 설치
          </button>
        )}
        <button type="button" className="btn-sm btn-ghost" onClick={() => (localStorage.setItem(NO, "1"), setShow(false))}>
          괜찮아요
        </button>
      </div>
    </section>
  );
}
