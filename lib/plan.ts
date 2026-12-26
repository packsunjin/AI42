import "server-only";
import { db, get } from "./db";

/** 요금제 숫자는 여기서만 정한다. 화면 문구도 이 값을 쓴다. */
export const PASS = {
  price: 4900, // 원
  days: 120, // 한 학기
  name: "모둠 패스 (120일)",
};

export const LIMITS = {
  free: { docs: 3, fileMB: 20 },
  pass: { docs: 1000, fileMB: 100, aiPerDay: 40 },
};

export function passOf(teamId: number): { active: boolean; expires_at: string | null } {
  const row = get<{ expires_at: string }>("SELECT expires_at FROM passes WHERE team_id = ?", teamId);
  if (!row) return { active: false, expires_at: null };
  return { active: row.expires_at > new Date().toISOString(), expires_at: row.expires_at };
}

/** 모둠 패스에만 있는 기능을 썼다고 적는다. 쓰기 전이면 7일 안에 전액 환불된다 */
export function usePass(teamId: number) {
  db.prepare("UPDATE orders SET used_at = datetime('now') WHERE team_id = ? AND status = 'paid' AND used_at IS NULL").run(teamId);
}

export const hasPass = (teamId: number) => passOf(teamId).active;

export function limitsFor(teamId: number) {
  return hasPass(teamId) ? LIMITS.pass : { ...LIMITS.free, aiPerDay: 0 };
}

/** 서버 AI(키 없이 쓰는 AI)는 운영자가 ANTHROPIC_API_KEY 를 넣었을 때만 켜진다 */
export const serverAiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);

export const PASS_REQUIRED = "모둠 패스가 있는 모둠에서 쓸 수 있어요.";

/** 모둠 하루 AI 횟수를 하나 쓴다. 다 썼으면 안내 문장을 돌려준다. */
export function takeAiQuota(teamId: number): string | null {
  const perDay = limitsFor(teamId).aiPerDay;
  if (!perDay) return PASS_REQUIRED;
  const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  const used = get<{ n: number }>("SELECT n FROM ai_usage WHERE team_id = ? AND day = ?", teamId, day)?.n ?? 0;
  if (used >= perDay) return `오늘은 AI를 ${perDay}번 다 썼어요. 내일 다시 쓸 수 있어요.`;
  db.prepare(
    "INSERT INTO ai_usage (team_id, day, n) VALUES (?, ?, 1) ON CONFLICT(team_id, day) DO UPDATE SET n = n + 1",
  ).run(teamId, day);
  usePass(teamId);
  return null;
}
