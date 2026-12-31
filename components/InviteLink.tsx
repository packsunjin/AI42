"use client";

import { useState } from "react";
import { toast } from "./Toast";

/** 초대 링크 보내기. 폰에서는 카카오톡 같은 앱을 고르는 창이 뜨고, 컴퓨터에서는 복사한다 */
export default function InviteLink({ code, team, teacher = false, label }: { code: string; team: string; teacher?: boolean; label?: string }) {
  const [msg, setMsg] = useState("");
  async function send() {
    const url = `${location.origin}/j/${code}`;
    const text = teacher ? `선생님, [${team}] 보고서 쓰는 과정을 여기서 보실 수 있어요.` : `[${team}] 글자리에서 같이 써요.`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) return navigator.share({ text, url }).catch(() => {}); // 창을 닫은 것
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setMsg("링크 복사됨");
      toast("링크를 복사했어요");
    } catch {
      setMsg(url); // 복사를 막은 브라우저
      toast("복사하지 못했어요", "error");
    }
  }
  return (
    <>
      <button type="button" className="btn-sm" onClick={send}>
        {label ?? (teacher ? "선생님 초대 링크" : "초대 링크 보내기")}
      </button>
      <small role="status" className="invite-msg">
        {msg}
      </small>
    </>
  );
}
