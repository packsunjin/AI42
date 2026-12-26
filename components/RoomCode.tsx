"use client";

import { useState } from "react";

/** 교실 컴퓨터에 띄우기: 로그인도 USB도 없이 숫자 여섯 자리로 */
export default function RoomCode({ docId }: { docId: number }) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  async function open() {
    const res = await fetch(`/api/docs/${docId}/show`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: true }) }).catch(() => null);
    if (!res?.ok) return setMsg("숫자를 받지 못했어요. 인터넷을 확인해 주세요.");
    setCode((await res.json()).code);
    setMsg("");
  }
  if (!code)
    return (
      <>
        <button type="button" className="btn room-open" onClick={open}>
          교실 컴퓨터에 띄우기
        </button>
        {msg && <p role="alert">{msg}</p>}
      </>
    );
  return (
    <div className="room">
      <p>교실 컴퓨터 주소창에</p>
      <b>{location.host}/p</b>
      <p>를 치고 이 숫자를 넣으세요. 로그인은 안 해도 돼요.</p>
      <strong aria-label={code.split("").join(" ")}>
        {code.slice(0, 3)} {code.slice(3)}
      </strong>
      <p className="muted">세 시간 동안 쓸 수 있어요. 대본은 교실 화면에 안 나와요.</p>
    </div>
  );
}
