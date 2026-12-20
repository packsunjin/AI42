"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions";

type Field = { name: string; label: string; type?: string; required?: boolean; textarea?: boolean };

/** 서버 액션에 연결된 폼. 실패하면 { error } 를 보여주고 입력값은 유지한다. */
export default function ActionForm({
  action,
  fields,
  submit,
  inline = false,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  fields: Field[];
  submit: string;
  inline?: boolean; // 입력칸 하나 + 버튼을 한 줄로
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className={inline ? "form form-inline" : "form"}>
      {fields.map((f) => (
        <p key={f.name}>
          <label>
            {f.label}
            {f.textarea ? (
              <textarea name={f.name} required={f.required} defaultValue={state?.values?.[f.name]} />
            ) : (
              <input name={f.name} type={f.type ?? "text"} required={f.required} defaultValue={state?.values?.[f.name]} />
            )}
          </label>
        </p>
      ))}
      {state?.error && <p role="alert">⚠ {state.error}</p>}
      {state?.message && <pre>{state.message}</pre>}
      <button type="submit" disabled={pending}>
        {pending ? "처리 중…" : submit}
      </button>
    </form>
  );
}
