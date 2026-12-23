"use client";

import { useEffect, useState } from "react";
import { getNumber } from "@/app/people";

/** 다른 컴퓨터에서 넣을 숫자. 3분이 지나면 사라진다 */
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
  return (
    <div className="my-number" aria-live="polite">
      {left > 0 && got && (
        <>
          <strong>
            {got.code.slice(0, 4)} {got.code.slice(4)}
          </strong>
          <p>
            {left >= 60 ? `${Math.floor(left / 60)}분 ` : ""}
            {left % 60}초 안에 넣으세요. 이 숫자로 내 계정에 들어올 수 있으니 남에게 보여 주지 마세요.
          </p>
        </>
      )}
      <button
        type="button"
        className={left > 0 ? "btn" : "btn-primary"}
        onClick={async () => {
          const { code, seconds } = await getNumber();
          setGot({ code, until: Date.now() + seconds * 1000 });
          setLeft(seconds);
        }}
      >
        {got ? "숫자 새로 받기" : "숫자 받기"}
      </button>
    </div>
  );
}
