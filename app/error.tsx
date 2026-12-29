"use client";

import { useEffect } from "react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // 사이트가 업데이트되기 전에 열어 둔 화면에서 누르면 옛 단추라 실패한다. 한 번은 알아서 새로 연다
    if (/Server Action|ChunkLoad|Loading chunk/i.test(`${error.name} ${error.message}`)) {
      const last = Number(sessionStorage.getItem("fresh") ?? 0);
      if (Date.now() - last > 30_000) {
        sessionStorage.setItem("fresh", String(Date.now()));
        location.reload();
        return;
      }
    }
    console.error(error);
  }, [error]);
  return (
    <main className="ui-page is-narrow acc-state">
      <h1>화면을 불러오지 못했어요</h1>
      {error.digest && <p className="ui-meta">오류 번호 {error.digest}</p>}
      <button type="button" className="btn btn-primary" onClick={() => reset()}>
        다시 시도
      </button>
    </main>
  );
}
