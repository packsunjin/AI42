"use client";

import Link from "next/link";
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
    <main className="narrow state-page">
      <p className="state-code">앗</p>
      <h1>화면을 불러오지 못했어요</h1>
      <p>
        잠깐 연결이 끊겼거나 서버에 문제가 생겼어요. 쓰던 문서는 글자를 칠 때마다 저장되니 걱정하지 마세요. 다시 시도해도
        안 되면 잠시 뒤에 들어와 주세요.
      </p>
      {error.digest && <p className="muted">오류 번호: {error.digest}</p>}
      <p className="row">
        <button type="button" className="btn btn-primary" onClick={() => reset()}>
          다시 시도
        </button>
        <Link href="/teams" className="btn">
          내 모둠으로 가기
        </Link>
      </p>
    </main>
  );
}
