"use client";

import { useEffect } from "react";

/** 서비스 워커 (public/sw.js): 앱처럼 설치하고, 인터넷이 끊겨도 전에 연 문서를 연다. 같이 쓰는 컴퓨터에서는 끄고 남긴 페이지를 지운다 */
export default function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    if (/(?:^|; )shared=1/.test(document.cookie)) {
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
      caches.delete("geuljari-pages").catch(() => {});
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
