import { fitJosa } from "./josa";

/*
 * 꼬리 질문: 내가 쓴 보고서 문장 하나에서 면접관이 이어 물을 질문 네 개를 규칙으로 짓는다 (AI 없음).
 * 왜 그 방법? → 다른 변인은? → 결과가 반대였다면? → 진로와 어떻게?
 * 답에 내 보고서의 구체적인 말(수치, 변인, 도구, 자주 쓴 낱말)이 들어 있는지 본다.
 * 서버와 화면이 같이 쓴다.
 */

export type TailStep = "why" | "vars" | "flip" | "career";
export type TailQ = { step: TailStep; q: string; why: string };
export type TailChain = { sid: string; docId: number; title: string; line: string; asks: TailQ[]; words: string[] };
export type TailCheck = { grounded: boolean; hits: string[] };

export const STEP_NAME: Record<TailStep, string> = { why: "왜 그 방법", vars: "다른 변인", flip: "결과가 반대라면", career: "진로 연결" };

/** 보고서에 자주 나오는 변인 */
const VARS = "온도 농도 시간 압력 질량 무게 부피 길이 거리 속도 높이 각도 습도 빛 조도 밝기 전압 전류 저항 pH 산도 양 개수 크기 넓이 두께 밀도 비율 기간 횟수 나이 학년 성별 소득 가격 인구 점수 거리 소리 진동수 파장 색 염분 당도 산소 이산화탄소".split(" ").filter((v) => v.length >= 2);
/** 도구와 방법 */
const TOOLS = "온도계 저울 전자저울 비커 삼각플라스크 메스실린더 스포이트 현미경 리트머스 지시약 센서 아두이노 타이머 스톱워치 자 줄자 각도기 분광기 페트리 배지 엑셀 스프레드시트 그래프 설문 설문지 인터뷰 면담 통계 회귀 평균 표준편차 코딩 파이썬 시뮬레이션 모형 앱 카메라 영상 문헌 논문 기사 통계청 데이터".split(" ");
const DEED = /조사|실험|측정|설계|제작|비교|분석|정리|그래프|설문|인터뷰|계산|관찰|기록|반복/;
const NUM = /\d+(?:[.,]\d+)?\s*(?:도|℃|°C|%|퍼센트|cm|mm|km|m|g|kg|mg|ml|mL|L|초|분|시간|일|주|회|번|배|개|명|ppm|pH|V|A|Ω|원|점)?/g;

/** 문장이 그대로면 같은 열쇠 (글 앞쪽을 고쳐도 답이 따라온다) */
const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};
const short = (s: string, n = 34) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const has = (text: string, w: string) => text.includes(w);

/** 문장과 보고서에서 숫자·변인·도구를 고른다 */
export function factsOf(line: string, report: string) {
  const nums = [...new Set((line.match(NUM) ?? []).map((s) => s.trim()).filter((s) => /\d/.test(s) && s.length >= 2))];
  const vars = VARS.filter((v) => has(line, v));
  const tools = TOOLS.filter((t) => has(line, t));
  const otherVars = VARS.filter((v) => !vars.includes(v) && has(report, v));
  return { nums, vars, tools, otherVars };
}

/** 문장 하나에서 꼬리 질문 네 개 */
export function chainOf(x: { docId: number; title: string; line: string; report: string; career: string }): TailChain {
  const { nums, vars, tools, otherVars } = factsOf(x.line, x.report);
  const tool = tools[0] ?? "";
  const deed = x.line.match(DEED)?.[0] ?? "";
  const v = vars[0] ?? "";
  const n = nums[0] ?? "";
  const c = x.career.trim();
  const asks: TailQ[] = [
    {
      step: "why",
      q: tool
        ? `${tool}${fitJosa(tool, "을")} 쓴 까닭은 무엇인가요? 다른 방법과 견주면 무엇이 나았나요?`
        : deed
          ? `왜 ${deed}${fitJosa(deed, "으로")} 알아보기로 했나요? 다른 방법과 견주면 무엇이 나았나요?`
          : "왜 이 방법으로 알아보기로 했나요? 다른 방법도 생각해 봤나요?",
      why: "고른 까닭 하나, 다른 방법의 약점 하나",
    },
    {
      step: "vars",
      q: v
        ? `${v} 말고 결과에 영향을 줄 변인은 무엇이었고, 어떻게 똑같이 맞췄나요?`
        : otherVars.length
          ? `${otherVars[0]}처럼 결과를 바꿀 수 있는 다른 조건은 어떻게 맞췄나요?`
          : "결과를 바꿀 수 있는 다른 조건은 무엇이었고, 어떻게 맞췄나요?",
      why: "바꾼 것, 그대로 둔 것, 맞춘 방법",
    },
    {
      step: "flip",
      q: n ? `${n}에서 나온 결과가 예상과 반대였다면 어떻게 해석했을까요?` : "결과가 예상과 반대로 나왔다면 무엇부터 다시 확인했을까요?",
      why: "가설, 오차 원인, 다시 할 실험",
    },
    {
      step: "career",
      q: c ? `이 탐구에서 알게 된 것을 ${c}${fitJosa(c, "으로")}서 어떻게 쓸 수 있을까요?` : "이 탐구가 희망 진로와 어떻게 이어지나요?",
      why: "진로에서 만날 장면 하나, 더 알아볼 것 하나",
    },
  ];
  return { sid: `t${x.docId}:${hash(x.line)}`, docId: x.docId, title: x.title, line: short(x.line, 120), asks, words: wordsOf(x.line, x.report) };
}

/** 답에서 찾아볼 내 보고서의 말: 숫자, 변인, 도구, 자주 쓴 이름씨 */
export function wordsOf(line: string, report: string, nouns: string[] = []): string[] {
  const f = factsOf(line, report);
  const reportNums = [...new Set((report.match(NUM) ?? []).map((s) => s.trim()).filter((s) => /\d/.test(s) && s.length >= 2))].slice(0, 20);
  const tools = TOOLS.filter((t) => has(report, t));
  return [...new Set([...f.nums, ...reportNums, ...f.vars, ...f.otherVars, ...tools, ...nouns])].filter((w) => w.length >= 2).slice(0, 60);
}

/** 답에 내 보고서의 말이 들어 있나. 숫자는 단위를 빼고도 맞춘다 */
export function checkAnswer(answer: string, words: string[]): TailCheck {
  const a = answer.replace(/\s+/g, " ");
  if (a.replace(/\s/g, "").length < 8) return { grounded: false, hits: [] };
  const hits = words.filter((w) => {
    if (a.includes(w)) return true;
    const n = w.match(/^\d+(?:[.,]\d+)?/)?.[0];
    return !!n && n.length >= 2 && new RegExp(`(^|[^\\d.])${n.replace(".", "\\.")}($|[^\\d])`).test(a);
  });
  return { grounded: hits.length > 0, hits: [...new Set(hits)].slice(0, 6) };
}

/** 문장 고르기 점수: 숫자, 변인, 도구, 한 일이 있으면 물을 게 많다 */
export function scoreLine(line: string): number {
  const f = factsOf(line, "");
  return f.nums.length * 3 + f.vars.length * 2 + f.tools.length * 2 + (DEED.test(line) ? 2 : 0) + Math.min(2, Math.floor(line.length / 40));
}
