"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import type { FormState } from "@/lib/form";

/**
 * 서로 평가 칸들(서버에서 그린 것)을 감싸는 폼: 내는 중, 낸 뒤 알림.
 * form action 으로 넘기면 React가 낸 뒤 칸을 비우므로 (덜 골라서 막혀도 다 지워진다) 직접 보낸다
 */
export default function PeerForm({ action, submit, children }: { action: (s: FormState, f: FormData) => Promise<FormState>; submit: string; children: ReactNode }) {
  const [state, act, pending] = useActionState(action, undefined);
  return (
    <form
      className="form peer-form"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        startTransition(() => act(f));
      }}
    >
      {children}
      {state?.error && <p role="alert">⚠ {state.error}</p>}
      {state?.message && <p role="status">{state.message}</p>}
      <button type="submit" disabled={pending}>
        {pending ? "내는 중…" : submit}
      </button>
    </form>
  );
}
