"use client";

import { useEffect } from "react";
import { whenIdle } from "@/lib/idle";

/**
 * 화면이 다 뜨고 한가해지면, 쓸 때 받는 창의 코드를 받아만 둔다 (실행은 안 해서 느린 폰도 안 멈춘다).
 * 누르면 바로 열리고, 서비스 워커가 이 기기에 남겨서 인터넷이 끊겨도 열린다
 */
export default function Prefetch({ files }: { files: string[] }) {
  useEffect(
    () =>
      whenIdle(() => {
        for (const href of files) {
          if (document.querySelector(`link[href="${href}"], script[src="${href}"]`)) continue;
          const l = document.createElement("link");
          l.rel = "prefetch";
          l.as = "script";
          l.href = href;
          document.head.append(l);
        }
      }, 2000),
    [files],
  );
  return null;
}
