/**
 * 문서 종류. 학생이 선생님께 내는 "생기부 재료"를 항목별로 정리한다.
 * bytes: NEIS 입력 한도 (한글 1자 = 3바이트). 2026학년도 기재요령 기준이며 학교마다 다를 수 있다.
 */
export type Kind =
  | "free"
  | "report"
  | "inquiry"
  | "experiment"
  | "reading"
  | "assessment"
  | "slides"
  | "selfeval"
  | "setuk"
  | "autonomy"
  | "club"
  | "career"
  | "behavior";

export const KINDS: { id: Kind; label: string; bytes: number; body: string }[] = [
  { id: "free", label: "자유 문서", bytes: 0, body: "" },
  {
    id: "report",
    label: "탐구 보고서",
    bytes: 0,
    body: `탐구 주제

어떤 수업, 어떤 질문에서 시작했나

탐구 질문과 가설

탐구 방법 (누가 무엇을 맡았는지도)

결과

결론과 한계

더 알아보고 싶은 것

참고 자료 (책, 기사, 사이트 주소)

AI 활용 내역 (⋯ 문서 관리의 "AI 활용 내역"에서 복사해 붙이기)
`,
  },
  {
    id: "inquiry",
    label: "교과 연계 주제 탐구 보고서",
    bytes: 0,
    body: `과목과 단원 (어느 수업에서 나온 궁금증인가)

탐구 질문 (한 문장으로)

왜 궁금했나, 이미 알려진 것

탐구 방법과 역할 나누기

알아낸 것 (자료, 표, 그래프)

내 생각과 해석

한계와 더 해 볼 것

진로와의 연결

참고 자료 (책, 기사, 사이트 주소와 본 날짜)

AI 활용 내역 (⋯ 문서 관리의 "AI 활용 내역"에서 복사해 붙이기)
`,
  },
  {
    id: "experiment",
    label: "실험 보고서",
    bytes: 0,
    body: `실험 제목

가설

변인 (바꾼 것, 같게 둔 것, 잰 것)

준비물

실험 방법 (순서대로, 반복 횟수)

결과 (표, 그래프, 사진 설명)

결과 해석

오차가 생긴 까닭과 고칠 점

결론

참고 자료

AI 활용 내역 (⋯ 문서 관리의 "AI 활용 내역"에서 복사해 붙이기)
`,
  },
  {
    id: "reading",
    label: "독서 탐구 보고서",
    bytes: 0,
    body: `책 제목, 지은이, 출판사

이 책을 고른 까닭 (수업, 궁금증과의 연결)

핵심 내용 요약

인상 깊은 부분과 그 까닭

책을 읽고 생긴 질문

더 찾아본 것 (다른 책, 기사)

생각이 어떻게 달라졌나

AI 활용 내역 (⋯ 문서 관리의 "AI 활용 내역"에서 복사해 붙이기)
`,
  },
  {
    id: "assessment",
    label: "수행평가 보고서",
    bytes: 0,
    body: `과제와 조건 (분량, 꼭 넣을 것, 마감)

주제와 고른 까닭

수업에서 배운 개념과 이어지는 곳

조사하거나 실험한 방법

알아낸 것 (숫자, 자료)

내 생각과 근거

참고 자료 (책, 기사, 사이트 주소와 본 날짜)

AI 활용 내역 (⋯ 문서 관리의 "AI 활용 내역"에서 복사해 붙이기)
`,
  },
  {
    id: "slides",
    label: "발표 자료 (PPT 대본)",
    bytes: 0,
    body: `1장 제목 (주제를 질문 한 줄로)

2장 왜 궁금했나

3장 어떻게 알아봤나 (사진이나 그림 한 장)

4장 알아낸 것 (숫자 하나를 크게)

5장 한계와 다음에 할 것

6장 참고 자료

예상 질문과 답
`,
  },
  {
    id: "selfeval",
    label: "세특 자기평가서",
    bytes: 1500,
    body: `과목

수업 시간에 한 활동 (언제, 무엇을)

내가 맡은 역할과 직접 한 일

활동하며 생긴 질문과 더 찾아본 것

알게 된 것과 생각이 달라진 점

성취기준과 연결되는 부분

다음에 더 알고 싶은 것
`,
  },
  {
    id: "setuk",
    label: "교과 세특 자료",
    bytes: 1500,
    body: `과목과 단원

수업 시간에 한 활동

내가 맡은 역할과 한 일

활동하며 생긴 질문, 더 찾아본 것

배우고 달라진 점
`,
  },
  {
    id: "autonomy",
    label: "자율·자치활동 기록",
    bytes: 1500,
    body: `활동 이름과 날짜

내가 맡은 역할

과정에서 한 일 (구체적으로)

배우고 달라진 점
`,
  },
  {
    id: "club",
    label: "동아리활동 기록",
    bytes: 1500,
    body: `동아리와 활동 주제

내가 맡은 역할

과정과 결과

배우고 달라진 점
`,
  },
  {
    id: "career",
    label: "진로활동 기록",
    bytes: 1500,
    body: `관심 진로와 계기

한 활동 (탐색, 체험, 독서)

알게 된 것과 생각의 변화

다음에 해 보고 싶은 것
`,
  },
  {
    id: "behavior",
    label: "행동특성 참고 자료",
    bytes: 900,
    body: `모둠 활동에서 보인 나의 모습 (구체적인 장면)

친구들이 본 나의 강점
`,
  },
];

export const kindOf = (id: string | null | undefined) => KINDS.find((k) => k.id === id) ?? KINDS[0];

/** 바이트 한도 고르기 (문서 화면) */
export const BYTE_PRESETS = [
  { label: "교과 세특 500자", bytes: 1500 },
  { label: "자율·자치 500자", bytes: 1500 },
  { label: "동아리 500자", bytes: 1500 },
  { label: "진로 500자", bytes: 1500 },
  { label: "행동특성 300자", bytes: 900 },
  { label: "바이트 한도 없음", bytes: 0 },
];

/** 소제목 줄은 45자 이하여야 소제목으로 보인다 (lib/docView.ts isHeading). 예전 양식의 소제목 줄. 이미 만든 문서에서도 소제목으로 보이게 남긴다 */
export const OLD_HEADINGS = ['AI 활용 내역 (문서 위 "AI 활용 내역"에서 복사해 붙이기)'];

/** 양식에 들어 있는 소제목 줄 (편집기에서 소제목으로 보이고, 목차가 된다) */
export const HEADING_LINES = new Set(
  [...KINDS.flatMap((k) => k.body.split("\n")), ...OLD_HEADINGS]
    .map((l) => l.trim())
    .filter(Boolean),
);
