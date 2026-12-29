/**
 * 생기부(고등학교) 영역별 한도와 문장 점검. 기준: 2026학년도 학교생활기록부 기재요령(교육부) + 종합지원포털 기재 문의 답변.
 * 바이트는 neis.ts countText (한글 3, 영문·숫자·공백 1, 줄바꿈 2).
 */
import { checkRecord, countText, type Flag } from "./neis";

export type Area = { id: string; label: string; chars: number; per: string };

/** 영역별 최대 글자 수. 창체·행특은 학년 단위, 세특은 과목마다 */
export const AREAS: Area[] = [
  { id: "subject", label: "교과 세부능력 및 특기사항", chars: 500, per: "과목마다" },
  { id: "personal", label: "개인별 세부능력 및 특기사항", chars: 500, per: "학년마다" },
  { id: "auto", label: "자율·자치활동 특기사항", chars: 500, per: "학년마다" },
  { id: "club", label: "동아리활동 특기사항", chars: 500, per: "학년마다" },
  { id: "career", label: "진로활동 특기사항", chars: 500, per: "학년마다" }, // 2026: 700 → 500
  { id: "behavior", label: "행동특성 및 종합의견", chars: 300, per: "학년마다" }, // 2026: 500 → 300
  { id: "volunteer", label: "봉사활동 실적 활동내용", chars: 50, per: "한 줄마다" },
];

export const areaOf = (id: string) => AREAS.find((a) => a.id === id);

/** 한도 확인: NEIS 바이트는 글자 수 × 3 */
export function checkLimit(text: string, id: string) {
  const a = areaOf(id);
  const { bytes } = countText(text.trim());
  const limit = a ? a.chars * 3 : 0;
  return { bytes, limit, over: limit > 0 && bytes > limit ? bytes - limit : 0 };
}

/* 문장 끝 낱말 (마침표·따옴표·괄호 앞, 또는 줄 끝) */
const END = /[가-힣]+(?=[.!?]?[)"'”’]*[ \t]*(?:\n|$))|[가-힣]+(?=[.!?][)"'”’]*\s)/g;

/** 특기사항 문장은 명사형 어미(~함, ~임, ~음)로 끝낸다. '~다', '~요'로 끝난 곳을 짚는다 */
export function checkStyle(text: string): Flag[] {
  const out: Flag[] = [];
  for (const m of text.matchAll(END)) {
    const w = m[0];
    if (!/(다|요|죠)$/.test(w) || /바다$/.test(w)) continue;
    out.push({ start: m.index!, end: m.index! + w.length, text: w, why: "문장은 '~함', '~임'처럼 명사형으로 끝내요." });
  }
  return out;
}

/** 생기부 칸 하나 전체 점검: 못 쓰는 말 + 문장 끝 + 한도 */
export function checkArea(text: string, id: string) {
  return { banned: checkRecord(text), style: checkStyle(text), ...checkLimit(text, id) };
}
