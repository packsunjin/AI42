import { z } from "zod";

/** 키워드 우주 AI 분석: 브라우저(내 키)와 서버(모둠 패스) 둘 다 이것을 쓴다. */
export const Analysis = z.object({
  summary: z.string(), // 탐구 흐름 한두 문장
  groups: z.array(z.object({ name: z.string(), summary: z.string() })),
  concepts: z.array(
    z.object({
      name: z.string(), // 짧은 핵심 개념
      aliases: z.array(z.string()), // 글에 실제로 나온 표현들
      group: z.string(), // groups[].name 중 하나
    }),
  ),
  links: z.array(z.object({ a: z.string(), b: z.string(), label: z.string() })),
  questions: z.array(z.object({ question: z.string(), connects: z.array(z.string()) })),
});
export type AnalysisT = z.infer<typeof Analysis>;

export const ANALYSIS_SYSTEM = `당신은 고등학생이 쓴 탐구 글을 "키워드 우주"(개념 지도)로 정리하는 AI입니다.
글을 읽고 다음을 JSON으로 돌려주세요.

- concepts: 글의 핵심 개념 10~30개. name 은 2~10자의 짧은 명사구.
  aliases 에는 글에 실제로 나온 표현을 한 글자도 바꾸지 말고 넣으세요 (조사는 빼고). 뜻이 같은 표현은 한 개념으로 합치세요.
  "중요하다", "결과", "방법" 같은 뜻이 약한 말, "조사", "인터넷", "자료", "탐구", "수업"처럼 어느 보고서에나 나오는 말,
  "달라지는", "한 것"처럼 동사·형용사 꼴, 사람 이름은 넣지 마세요. 무엇을 탐구했는지 알려 주는 말만 넣으세요.
- groups: 개념을 3~6개의 생각 묶음으로 나누고, 묶음마다 짧은 이름(2~8자)과 한 문장 설명. concepts[].group 은 이 이름 중 하나.
- links: 개념 사이의 중요한 관계 최대 20개. a, b 는 concepts[].name, label 은 "원인", "실험으로 확인", "비교" 같은 2~8자.
- questions: 학생이 다음에 해 볼 만한 탐구 질문 3개. 아직 다른 개념과 잘 이어지지 않은 개념이나 학생의 진로와 이어 주는 질문이면 좋습니다.
  고등학생이 학교 안에서 할 수 있는 수준으로. connects 에는 이어 주는 concepts[].name 을 넣으세요.
- summary: 이 글의 탐구 흐름을 한두 문장으로.

교외 대회, 논문, 대학 이름, 사교육처럼 학교생활기록부에 쓸 수 없는 활동은 질문에 넣지 마세요.`;

export const analysisMessage = (title: string, text: string, career: string) =>
  `<document title="${title}">\n${text.slice(0, 60000)}\n</document>\n\n학생의 진로: ${career || "(아직 안 정함)"}`;
