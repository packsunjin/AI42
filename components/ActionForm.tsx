"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions";

type Field = {
  name: string;
  label: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  textarea?: boolean;
  autoComplete?: string;
};

/** Generic form bound to a server action that returns `{ error }` on failure. */
export default function ActionForm({
  action,
  fields,
  submit,
  pending = "처리 중…",
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  fields: Field[];
  submit: string;
  pending?: string;
}) {
  const [state, formAction, isPending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="stack">
      {fields.map((f) => (
        <label key={f.name}>
          {f.label}
          {f.textarea ? (
            <textarea name={f.name} defaultValue={state?.values?.[f.name]} placeholder={f.placeholder} required={f.required} rows={2} />
          ) : (
            <input
              name={f.name}
              type={f.type ?? "text"}
              defaultValue={state?.values?.[f.name]}
              placeholder={f.placeholder}
              required={f.required}
              autoComplete={f.autoComplete}
            />
          )}
        </label>
      ))}
      {state?.error && <p className="error" role="alert">{state.error}</p>}
      <button type="submit" disabled={isPending}>{isPending ? pending : submit}</button>
    </form>
  );
}
