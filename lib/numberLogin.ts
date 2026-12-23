import "server-only";
import { randomInt } from "node:crypto";

/*
 * 휴대폰에 뜬 숫자로 학교 컴퓨터에 로그인하기.
 * 로그인된 기기가 숫자를 받고, 다른 컴퓨터가 그 숫자를 넣으면 같은 사람으로 로그인된다. 3분 동안 한 번만 쓸 수 있다.
 */
const SECONDS = 180;
const g = globalThis as unknown as { __numbers?: Map<string, { user: number; until: number }> };
const numbers = (g.__numbers ??= new Map());

export function newNumber(user: number): { code: string; seconds: number } {
  const now = Date.now();
  for (const [k, v] of numbers) if (v.user === user || v.until < now) numbers.delete(k); // 새로 받으면 앞의 숫자는 못 쓴다
  const code = String(randomInt(1e8)).padStart(8, "0");
  numbers.set(code, { user, until: now + SECONDS * 1000 });
  return { code, seconds: SECONDS };
}

/** 숫자의 주인. 틀렸거나 시간이 지났으면 null */
export function takeNumber(code: string): number | null {
  const x = numbers.get(code);
  numbers.delete(code);
  return x && x.until > Date.now() ? x.user : null;
}
