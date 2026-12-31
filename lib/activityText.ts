// 창체 기록 (/record/activity): 영역마다 특기사항 초안을 짓는다 (서버·화면 같이 씀, 규칙만)
import { fitJosa } from "./josa";
import { fitRecord, type FitResult, type PieceKind } from "./recordFit";

export type Area = "자율" | "동아리" | "진로";
export const AREAS: Area[] = ["자율", "동아리", "진로"];
export const AREA_NAME: Record<Area, string> = { 자율: "자율·자치활동", 동아리: "동아리활동", 진로: "진로활동" };

/**
 * 영역별 특기사항 한도 (글자). 학교생활기록부 기재요령을 따르며, 해마다 바뀔 수 있다.
 * NEIS는 바이트로 재므로 한글 1자 = 3바이트로 바꿔 쓴다.
 */
export const AREA_LIMIT: Record<Area, number> = { 자율: 500, 동아리: 500, 진로: 700 };
export const limitBytes = (a: Area) => AREA_LIMIT[a] * 3;

export type Activity = { id: number; day: string; area: Area; what: string; role: string; learned: string };

const end = (s: string) => {
  const t = s.trim().replace(/\s+/g, " ");
  return !t ? "" : /[.!?]$/.test(t) ? t : t + ".";
};

/** 활동 하나를 조각으로: 한 일, 맡은 것, 배운 것 */
export function pieces(a: Pick<Activity, "what" | "role" | "learned">): { kind: PieceKind; text: string }[] {
  const out: { kind: PieceKind; text: string }[] = [];
  const role = a.role.trim().replace(/[.]$/, "");
  if (a.what.trim()) out.push({ kind: "did", text: end(a.what) });
  if (role) out.push({ kind: "did", text: /[다함음됨]\.?$/.test(role) ? end(role) : `${role}${fitJosa(role, "을")} 맡음.` });
  if (a.learned.trim()) out.push({ kind: "learned", text: end(a.learned) });
  return out;
}

/** 고른 활동을 날짜 차례로 이어, 영역 한도에 맞춘 초안 */
export function buildDraft(list: Activity[], area: Area, career = "", ham = true): FitResult {
  const ps = list
    .filter((a) => a.area === area)
    .sort((x, y) => x.day.localeCompare(y.day) || x.id - y.id)
    .flatMap(pieces);
  return fitRecord(ps, limitBytes(area), { ham, career });
}

/** 초안이 나아지는 곳: 맡은 것, 배운 것, 수치가 빠진 활동 수 */
export function holes(list: Activity[]) {
  return {
    role: list.filter((a) => !a.role.trim()).length,
    learned: list.filter((a) => !a.learned.trim()).length,
    numbers: list.filter((a) => !/\d/.test(a.what + a.role + a.learned)).length,
  };
}
