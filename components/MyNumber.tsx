"use client";

import { useEffect, useState } from "react";
import { getNumber } from "@/app/people";

/** 다른 컴퓨터의 로그인 화면에 넣을 숫자. 3분이 지나면 사라진다 */
export default function MyNumber() {
  const [got, setGot] = useState<{ code: string; until: number } | null>(null);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!got) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((got.until - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [got]);
  const shown = left > 0 && got;
  return (
    <div className="my-number">
      <div className="ui-row">
        <span className="ui-row-main">
          <span className="ui-row-title">숫자 로그인</span>
          <span className="ui-row-meta">다른 기기에서 이 숫자로 로그인</span>
        </span>
        <button
          type="button"
          className="btn-sm"
          onClick={async () => {
            const { code, seconds } = await getNumber();
            setGot({ code, until: Date.now() + seconds * 1000 });
            setLeft(seconds);
          }}
        >
          {got ? "새로 받기" : "숫자 받기"}
        </button>
      </div>
      {/* 숫자는 한 번만 읽어 주고, 1초마다 바뀌는 남은 시간은 읽지 않는다 */}
      <div className="my-code" aria-live="polite">
        {shown && (
          <strong>
            {got.code.slice(0, 4)} {got.code.slice(4)}
          </strong>
        )}
      </div>
      {shown && (
        <p className="ui-meta">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} 남음, 남에게 보여 주지 마세요
        </p>
      )}
    </div>
  );
}
