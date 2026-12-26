"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { FormState } from "@/app/actions";

type Field = {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  textarea?: boolean;
  options?: [string, string][]; // 고르기: [값, 보이는 글]
  accept?: string; // type="file" 일 때 받을 파일
  mode?: "numeric"; // 휴대폰 자판
  auto?: string; // 브라우저 자동 완성 종류 (email, current-password 등)
  hint?: string;
  value?: string; // 처음 값
  placeholder?: string; // 무엇을 적을지 모를 때 보이는 예
};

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
      {fields.map((f) => f.type === "checkbox" ? (
        <label key={f.name} className="pay-agree">
          <input type="checkbox" name={f.name} defaultChecked={!!f.value} />
          <span>{f.label}</span>
        </label>
      ) : (
        <p key={f.name}>
          <label>
            {f.label}
            {f.options ? (
              // key: 막혀서 돌아온 값으로 다시 그린다 (React는 처음 뒤에 바뀐 defaultValue를 고르기 칸에 안 넣어서, 폼을 비울 때 처음 값으로 돌아간다)
              <select key={state?.values?.[f.name] ?? f.value} name={f.name} defaultValue={state?.values?.[f.name] ?? f.value}>
                {f.options.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            ) : f.textarea ? (
              <textarea name={f.name} required={f.required} defaultValue={state?.values?.[f.name] ?? f.value} />
            ) : f.type === "password" ? (
              <Password name={f.name} auto={f.auto} />
            ) : (
              <input
                autoComplete={f.auto}
                inputMode={f.mode}
                name={f.name}
                type={f.type ?? "text"}
                placeholder={f.placeholder}
                accept={f.accept}
                required={f.required}
                defaultValue={f.type === "file" ? undefined : (state?.values?.[f.name] ?? f.value)}
              />
            )}
          </label>
          {f.hint && <small className="field-hint">{f.hint}</small>}
        </p>
      ))}
      {state?.error && <p role="alert">⚠ {state.error}</p>}
      {state?.message && (state.message.includes("\n") ? <pre>{state.message}</pre> : <p role="status">{state.message}</p>)}
      <button type="submit" disabled={pending}>
        {pending ? "처리 중…" : submit}
      </button>
    </form>
  );
}

/** 비밀번호 칸: 눈 단추로 보면서 칠 수 있다 */
function Password({ name, auto }: { name: string; auto?: string }) {
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  return (
    <span className="pw">
      <input name={name} type={show ? "text" : "password"} autoComplete={auto} autoCapitalize="none" spellCheck={false} required onKeyUp={(e) => setCaps(e.getModifierState?.("CapsLock") ?? false)} />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? "비밀번호 숨기기" : "비밀번호 보기"} aria-pressed={show}>
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
      {caps && <small className="field-hint">Caps Lock이 켜져 있어요</small>}
    </span>
  );
}
