"use client";

import { useState } from "react";

/** 초대 링크 보내기. 폰에서는 카카오톡 같은 앱을 고르는 창이 뜨고, 컴퓨터에서는 복사한다 */
export default function InviteLink({ code, team, label = "초대 링크 보내기" }: { code: string; team: string; label?: string }) {
  const [msg, setMsg] = useState("");
  async function send() {
    const url = `${location.origin}/j/${code}`;
    const text = `[${team}] 글자리에서 같이 써요.`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) return navigator.share({ text, url }).catch(() => {}); // 창을 닫은 것
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setMsg("복사했어요. 단톡방에 붙여 넣으세요.");
    } catch {
      setMsg(url); // 복사를 막은 브라우저
    }
  }
  return (
    <>
      <button type="button" className="btn-primary" onClick={send}>
        {label}
      </button>
      <small role="status">{msg}</small>
    </>
  );
}
