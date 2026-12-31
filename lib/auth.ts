import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

const COOKIE = "session";
const SHARED = "shared"; // 같이 쓰는 컴퓨터라는 표시. 화면이 이걸 보고 글을 창을 닫으면 사라지는 곳에 둔다 (lib/box.ts)
const DAYS = 60; // 쓰는 동안은 계속 늘어난다
const SHARED_HOURS = 4;

export type User = { id: number; email: string; name: string; career: string; demo?: true };

/* ── 가입 없이 둘러보기 (lib/demo.ts). 둘러보기 로그인은 토큰이 DEMO_PREFIX 로 시작하고 DEMO_EMAIL 사람만 된다.
   middleware.ts 가 이 토큰의 GET 아닌 요청을 모두 막는다. 같은 글자를 거기에도 적어 두었다 ── */
export const DEMO_PREFIX = "demo_";
export const DEMO_EMAIL = "guest@demo"; // 점 없는 주소: 가입 화면(signup)은 받지 않으니 진짜 사람이 이 주소를 가질 수 없다
const DEMO_HOURS = 2;

/** 둘러보기 로그인. 비밀번호가 없어서 이 사람으로는 따로 로그인할 수 없고, 기간도 늘어나지 않는다 (shared = 1) */
export async function createDemoSession(userId: number) {
  const token = DEMO_PREFIX + randomBytes(32).toString("hex");
  const expires = after(DEMO_HOURS * 3600_000);
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(after(0).toISOString());
  db.prepare("INSERT INTO sessions (token, user_id, expires_at, shared) VALUES (?, ?, ?, 1)").run(token, userId, expires.toISOString());
  await setCookie(token, expires);
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const after = (ms: number) => new Date(Date.now() + ms);

/** expires 가 없으면 창을 닫을 때 사라지는 쿠키 */
async function setCookie(token: string, expires?: Date) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Secure only over HTTPS, so `npm start` on a plain-http school LAN still works.
    secure: (await headers()).get("x-forwarded-proto")?.split(",")[0].trim() === "https",
    path: "/",
    expires,
  });
}

/** shared: 학교 컴퓨터처럼 같이 쓰는 기기. 창을 닫거나 네 시간이 지나면 저절로 로그아웃된다 */
export async function createSession(userId: number, shared = false) {
  const token = randomBytes(32).toString("hex");
  const expires = after(shared ? SHARED_HOURS * 3600_000 : DAYS * 86400_000);
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(after(0).toISOString());
  db.prepare("INSERT INTO sessions (token, user_id, expires_at, shared) VALUES (?, ?, ?, ?)").run(token, userId, expires.toISOString(), Number(shared));
  await setCookie(token, shared ? undefined : expires);
  if (shared) (await cookies()).set(SHARED, "1", { sameSite: "lax", path: "/" });
  else (await cookies()).delete(SHARED);
}

/** 쓰고 있는 동안은 로그인이 풀리지 않게 기간을 다시 늘린다 (같이 쓰는 컴퓨터는 빼고) */
export async function keepSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  const expires = after(DAYS * 86400_000);
  if (token && db.prepare("UPDATE sessions SET expires_at = ? WHERE token = ? AND shared = 0 AND expires_at < ?").run(expires.toISOString(), token, after((DAYS / 2) * 86400_000).toISOString()).changes)
    await setCookie(token, expires);
}

/** 지금 로그인. 폰 알림을 받는 기기를 이 로그인에 묶는다 (lib/push.ts) */
export async function currentSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  const row = token ? db.prepare("SELECT token, user_id, shared FROM sessions WHERE token = ?").get(token) : undefined;
  return row ? { ...(row as { token: string; user_id: number; shared: number }) } : null;
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  store.delete(COOKIE);
  store.delete(SHARED);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.career, s.expires_at FROM sessions s
       JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
    )
    .get(token) as (User & { expires_at: string }) | undefined;
  if (!row) return null;
  if (new Date(row.expires_at) < new Date()) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  // 둘러보기: 토큰과 사람이 둘 다 둘러보기여야 하고, 서버 액션(쓰기)에서는 로그인 안 한 것으로 본다
  const demo = token.startsWith(DEMO_PREFIX);
  if (demo !== (row.email === DEMO_EMAIL)) return null;
  if (demo && (await headers()).get("next-action")) return null;
  return { id: row.id, email: row.email, name: row.name, career: row.career, ...(demo ? { demo: true as const } : {}) };
}

/** 로그인한 뒤 돌아갈 주소. 우리 사이트 안의 주소만 받는다 */
export const safeNext = (next: unknown) => (typeof next === "string" && /^\/(?![/\\])[\w\-/?=&.%]{0,200}$/.test(next) ? next : "/teams");

/** For pages: redirect to /login when signed out. */
export async function requireUser(next = ""): Promise<User> {
  const user = await currentUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}
