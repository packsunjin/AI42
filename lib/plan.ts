import "server-only";
import { get } from "./db";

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

export const hasPass = (teamId: number) => passOf(teamId).active;

export function limitsFor(teamId: number) {
  return hasPass(teamId) ? LIMITS.pass : { ...LIMITS.free, aiPerDay: 0 };
}

/** 서버 AI(키 없이 쓰는 AI)는 운영자가 ANTHROPIC_API_KEY 를 넣었을 때만 켜진다 */
export const serverAiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);

export const PASS_REQUIRED = "모둠 패스가 있는 모둠에서 쓸 수 있어요.";
