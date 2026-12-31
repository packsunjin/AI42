"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "./Toast";

/** 제출함: 지금 글을 제출본으로 얼려 둔다. 내고 나서도 계속 고칠 수 있고, 다시 내면 새 제출본이 하나 더 남는다 */
export default function SubmitButton({ docId, done, menu = false }: { docId: number; done: boolean; menu?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!confirm(done ? "지금 글로 다시 제출할까요? 앞선 제출본도 남아요." : "지금 글을 제출본으로 남길까요? 내고 나서도 계속 고칠 수 있어요.")) return;
    setBusy(true);
    const r = await fetch(`/api/docs/${docId}/submit`, { method: "POST" }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    setBusy(false);
    if (!r?.ok) return toast(j?.error ?? "제출하지 못했어요. 다시 해 주세요.", "error");
    toast(`${j.last.day} 제출본을 남겼어요`);
    router.refresh();
  };
  return (
    <button type="button" className={menu ? "menu-link" : done ? "btn" : "btn-primary"} disabled={busy} onClick={go}>
      {busy ? "남기는 중…" : done ? "다시 제출" : "제출함"}
    </button>
  );
}
