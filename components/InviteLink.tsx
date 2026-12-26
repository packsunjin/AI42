"use client";

import { useState } from "react";

/** 초대 링크 보내기. 폰에서는 카카오톡 같은 앱을 고르는 창이 뜨고, 컴퓨터에서는 복사한다 */
export default function InviteLink({ code, team, teacher = false }: { code: string; team: string; teacher?: boolean }) {
  const [msg, setMsg] = useState("");
  async function send() {
    const url = `${location.origin}/j/${code}`;
    const text = teacher ? `선생님, [${team}] 보고서 쓰는 과정을 여기서 보실 수 있어요. 댓글도 남기실 수 있어요.` : `[${team}] 글자리에서 같이 써요.`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) return navigator.share({ text, url }).catch(() => {}); // 창을 닫은 것
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setMsg(`복사했어요. ${teacher ? "선생님께 보내는 메시지에" : "단톡방에"} 붙여 넣으세요.`);
    } catch {
      setMsg(url); // 복사를 막은 브라우저
    }
  }
  return (
    <>
      <button type="button" className={teacher ? "" : "btn-primary"} onClick={send}>
        {teacher ? "선생님께 링크 보내기" : "초대 링크 보내기"}
      </button>
      <small role="status">{msg}</small>
    </>
  );
}
