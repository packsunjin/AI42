/**
 * 문서 종류. 학생이 선생님께 내는 "생기부 재료"를 항목별로 정리한다.
 * bytes: NEIS 입력 한도 (한글 1자 = 3바이트). 2026학년도 기재요령 기준이며 학교마다 다를 수 있다.
 */
export type Kind = "free" | "report" | "setuk" | "autonomy" | "club" | "career" | "behavior";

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
  { label: "한도 없음", bytes: 0 },
];
