import "server-only";

export const ipOf = (h: Headers) => h.get("x-forwarded-for")?.split(",")[0].trim() || "local";

/** 비밀번호를 마구 넣어 보는 것 막기: minutes 분 안에 max 번을 넘으면 true */
const g = globalThis as unknown as { __tries?: Map<string, number[]> };
const tries = (g.__tries ??= new Map());

export function tooMany(key: string, max: number, minutes: number): boolean {
  const now = Date.now();
  const recent = (tries.get(key) ?? []).filter((t: number) => now - t < minutes * 60_000);
  recent.push(now);
  tries.set(key, recent);
  if (tries.size > 5000) for (const [k, v] of tries) if (now - v[v.length - 1] > 3600_000) tries.delete(k);
  return recent.length > max;
}
