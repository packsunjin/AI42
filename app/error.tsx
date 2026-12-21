"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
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
