"use client";

/** 맨 바깥 틀(layout)까지 깨졌을 때. 스타일이 없을 수 있어 꾸밈 없이 둔다. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="ko">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 24, lineHeight: 1.6 }}>
        <h1>화면을 불러오지 못했어요</h1>
        <p>잠시 뒤에 다시 시도해 주세요. 쓰던 문서는 이미 저장돼 있어요.</p>
        <button type="button" onClick={() => reset()}>
          다시 시도
        </button>{" "}
        <a href="/teams">내 모둠으로 가기</a>
      </body>
    </html>
  );
}
