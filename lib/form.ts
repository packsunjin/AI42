/** 서버 액션이 ActionForm 에 돌려주는 것 */
export type FormState = { error?: string; message?: string; values?: Record<string, string> } | undefined;

/** Echo non-secret fields back so the form keeps what the user typed after an error. */
export const fail = (form: FormData, error: string, keys: string[]): FormState => ({
  error,
  values: Object.fromEntries(keys.map((k) => [k, String(form.get(k) ?? "")])),
});

export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
