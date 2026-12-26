"use client";

import { useState } from "react";

/** 모둠원 콕 찌르기: 그 사람이 맡은 일과 마감을 넣어 알림이 간다 (lib/notify.ts 의 poke) */
export default function PokeButton({ teamId, to, name }: { teamId: number; to: number; name: string }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (msg) return <small role="status">{msg}</small>;
  return (
    <button
      type="button"
      className="btn-sm btn-ghost"
      aria-label={`${name} 콕 찌르기`}
      title="맡은 일과 마감을 넣어 알림을 보내요 (하루 한 번)"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await fetch(`/api/teams/${teamId}/poke`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to }) }).catch(() => null);
        setMsg(r?.ok ? "콕 찔렀어요" : ((await r?.json().catch(() => null))?.error ?? "보내지 못했어요. 인터넷을 확인해 주세요."));
        setBusy(false);
      }}
    >
      콕 찌르기
    </button>
  );
}
