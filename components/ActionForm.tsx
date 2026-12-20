"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions";

type Field = { name: string; label: string; type?: string; required?: boolean; textarea?: boolean };

/** 서버 액션에 연결된 폼. 실패하면 { error } 를 보여주고 입력값은 유지한다. */
export default function ActionForm({
  action,
  fields,
  submit,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  fields: Field[];
  submit: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      {fields.map((f) => (
        <p key={f.name}>
          <label>
            {f.label}
            <br />
            {f.textarea ? (
              <textarea name={f.name} required={f.required} defaultValue={state?.values?.[f.name]} />
            ) : (
              <input name={f.name} type={f.type ?? "text"} required={f.required} defaultValue={state?.values?.[f.name]} />
            )}
          </label>
        </p>
      ))}
      {state?.error && <p role="alert">⚠ {state.error}</p>}
      {state?.message && <pre style={{ whiteSpace: "pre-wrap" }}>{state.message}</pre>}
      <button type="submit" disabled={pending}>{submit}</button>
    </form>
  );
}
