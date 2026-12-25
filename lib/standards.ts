import { kindOf, type Kind } from "./templates";

/**
 * 문서 종류마다 다른 기준. 빈 곳 찾기(lib/gaps.ts)와 AI 지시문이 같이 쓴다.
 * 입시, 기재요령, 수행평가 지침이 바뀌면 이 파일만 고치고 UPDATED 를 그달로 바꾼다.
 */
export const UPDATED = "2026-12";

/** 글 어딘가에 꼭 있어야 하는 것. has 가 글에 없으면 ask 를 묻고, 답은 where 칸에 넣는다. */
export type Need = {
  id: string;
  has: RegExp;
  why: string;
  ask: string;
  hint: string;
  where: RegExp;
  /** 답이 낱말뿐일 때 문장으로 만드는 틀. {} 자리에 답이 들어간다 */
  frame: string;
  /** 이런 제목의 칸이 채워져 있으면 이미 쓴 것으로 본다 */
  title?: RegExp;
  group?: 2;
};

export const NEED = {
  class: {
    id: "class",
    has: /수업|단원|교과|(국어|영어|수학|과학|물리학?|화학|사회|역사|한국사|지리|윤리|경제|정치|법|정보|기술|가정|음악|미술|체육|통계|미적분|기하|프로그래밍|진로|한문) ?(시간|선생님)/,
    why: "수업과 이어지는 말이 없어요",
    ask: "어느 과목, 어느 단원에서 나온 궁금증이야?",
    hint: "예: 통합과학 생태계 단원",
    where: /수업|과목|동기|시작|궁금|계기|까닭|개념/,
    frame: "이 주제는 {} 수업에서 시작되었다",
  },
  question: {
    id: "question",
    has: /\?|궁금|질문은|가설|알아보(고|려|기)/,
    why: "무엇이 궁금했는지 없어요",
    ask: "한 문장으로, 뭐가 궁금했어?",
    hint: "예: 소금물이 진하면 싹이 늦게 틀까?",
    where: /질문|주제|동기|궁금/,
    frame: "{}이/가 궁금했다",
  },
  who: {
    id: "who",
    has: /맡|담당|역할은|나누어 (했|조사|실험)|혼자|각자|다 같이|다 함께|(?<!우리|저희|누)(이가|가) ((표|글|그래프|자료|사진|실험|조사|정리|기록|측정|발표|촬영|계산|관찰|분석|준비)(을|를)? ?)?(했|하고|하였|만들|그렸|찍|적었|찾)/,
    why: "누가 무엇을 했는지 없어요",
    ask: "누가 뭘 맡았어?",
    hint: "예: 실험은 민수, 표는 지은",
    where: /역할|방법|과정|활동/,
    title: /역할/,
    frame: "{}이/가 맡았다",
  },
  me: {
    id: "me",
    has: /내가|나는|저는|제가|직접|맡|제안|건의|기획|이끌|발표|만들|만듦|정리|설명|그려|그렸|냈|(문제|의견|아이디어)[을를] 냄/,
    why: "내가 한 일이 안 보여요",
    ask: "그중에 네가 직접 한 건 뭐야?",
    hint: "예: 전극 꽂고 값 적는 거 했어",
    where: /역할|한 일|활동|과정/,
    frame: "{}을/를 직접 했다",
  },
  repeat: {
    id: "repeat",
    has: /(\d+|한|두|세|네|다섯)\s?(번|회|차례)|반복/,
    why: "몇 번 했는지 없어요",
    ask: "같은 걸 몇 번 반복했어?",
    hint: "예: 3번",
    where: /방법|과정/,
    frame: "같은 조건으로 {} 반복했다",
  },
  number: {
    id: "number",
    has: /\d+(\.\d+)?\s?(%|℃|도|cm|mm|m|km|g|kg|mL|ml|L|초|분|시간|일|번|회|명|개|배|점|원|V|mV|Hz|퍼센트)/,
    why: "결과에 숫자가 하나도 없어요",
    ask: "결과에서 제일 중요한 숫자 하나는 뭐야?",
    hint: "예: 소금물 2%에서는 10개 중 4개만 싹이 텄어",
    where: /결과|알아낸|자료/,
    frame: "가장 중요한 값은 {}이다",
  },
  limit: {
    id: "limit",
    has: /한계|오차|아쉬|부족|못했|(?<![가-힣])못 |잘못|실패|어려웠|틀렸|수도 있|(수|시간|기간|표본|자료)[가이] (너무 |조금 )?(적|짧|모자)/,
    why: "잘 안 된 점이 없어요",
    ask: "잘 안 된 거나 틀렸을 것 같은 데는 어디야?",
    hint: "예: 온도를 똑같이 못 맞췄어",
    where: /한계|오차|결론|해석/,
    title: /한계|오차|아쉬|고칠/,
    frame: "{}이/가 아쉬웠다",
  },
  source: {
    id: "source",
    has: /https?:|「|『|《|출처|참고 ?문헌|지음|출판|\.(kr|com|org|net)/,
    why: "참고한 자료가 하나도 없어요",
    ask: "본 책, 기사, 사이트 이름이랑 주소를 적어 줘",
    hint: "예: 국립수산과학원 누리집 https://…",
    where: /참고|출처/,
    title: /참고|출처/,
    frame: "",
    group: 2,
  },
  change: {
    id: "change",
    has: /알게|깨달|달라|바뀌|배웠|배움|느꼈|느낌/,
    why: "하고 나서 달라진 점이 없어요",
    ask: "하기 전이랑 생각이 뭐가 달라졌어?",
    hint: "예: 숫자가 나와도 바로 믿으면 안 된다는 거",
    where: /달라|배우|배운|느낀|변화|생각/,
    title: /달라|배운|느낀|변화/,
    frame: "{}을/를 알게 되었다",
  },
  when: {
    id: "when",
    has: /\d{1,2}\s?월|\d{4}[.\-년]|학기|작년|올해|지난 ?(주|달|해)|방학/,
    why: "언제 한 활동인지 없어요",
    ask: "언제 한 활동이야?",
    hint: "예: 5월 학급 회의",
    where: /이름|날짜|주제|활동/,
    frame: "{}에 한 활동이다",
  },
  next: {
    id: "next",
    has: /다음에|앞으로|더 (알아|해) ?보|후속|이어서|계획|싶|[볼할잴] 것이|[볼할잴] 것임/,
    why: "다음에 할 일이 없어요",
    ask: "이거 다음에 딱 하나만 더 해 본다면?",
    hint: "예: 다른 식물로도 재 볼 거야",
    where: /다음|더 |한계|결론|계획/,
    title: /다음|더 |계획/,
    frame: "다음에는 {}을/를 해 볼 것이다",
  },
  rule: {
    id: "rule",
    has: /조건|채점|평가 ?기준|분량|쪽|이내|이상/,
    why: "선생님이 정한 조건이 안 적혀 있어요",
    ask: "선생님이 꼭 넣으라고 한 게 뭐였어?",
    hint: "예: 표 1개, 출처 2개, A4 2쪽",
    where: /조건|과제/,
    title: /조건/,
    frame: "조건은 {}이다",
  },
  qna: {
    id: "qna",
    has: /질문.{0,20}(답|:)|Q[.:]|물어보|[나까]요\?/,
    why: "예상 질문이 없어요",
    ask: "선생님이 제일 물어볼 것 같은 건 뭐야? 답도 같이",
    hint: "예: 왜 3번만 쟀나요? 시간이 하루뿐이라서",
    where: /질문/,
    title: /질문과 답|예상 ?질문/,
    frame: "{}",
  },
} satisfies Record<string, Need>;

type Standard = { needs: Need[]; ai: string };

const RECORD =
  "학교생활기록부에 옮겨 적힐 글의 재료입니다. 교외 대회, 논문, 대학 이름, 사교육, 부모 직업은 쓸 수 없습니다. 바이트 한도가 있으니 느낌보다 한 일을 먼저 씁니다.";

const STANDARD: Partial<Record<Kind, Standard>> = {
  report: {
    needs: [NEED.class, NEED.who, NEED.number, NEED.limit, NEED.source],
    ai: "탐구 보고서입니다. 수업에서 나온 궁금증, 직접 한 과정(횟수, 조건, 맡은 사람), 숫자로 말하는 결과, 한계, 출처가 보여야 합니다. 결과보다 왜 그렇게 했는지가 중요합니다.",
  },
  inquiry: {
    needs: [NEED.class, NEED.question, NEED.who, NEED.number, NEED.limit, NEED.source],
    ai: "교과 연계 주제 탐구 보고서입니다. 어느 과목 어느 단원의 개념에서 나온 질문인지, 배운 개념을 어디에 썼는지가 분명해야 합니다. 자료를 옮긴 것과 스스로 해석한 것을 구별해 주세요.",
  },
  experiment: {
    needs: [NEED.repeat, NEED.number, NEED.who, NEED.limit, NEED.source],
    ai: "실험 보고서입니다. 바꾼 것과 같게 둔 것, 반복 횟수, 단위가 붙은 측정값, 오차의 까닭이 있어야 합니다. 재지 않은 것을 잰 것처럼 쓴 문장이 없는지 특히 살펴 주세요.",
  },
  reading: {
    needs: [NEED.class, NEED.change, NEED.next],
    ai: "독서 탐구 보고서입니다. 줄거리보다 왜 이 책을 골랐는지, 어느 부분에서 생각이 바뀌었는지, 책 다음에 무엇을 더 찾아봤는지가 중요합니다.",
  },
  assessment: {
    needs: [NEED.rule, NEED.class, NEED.number, NEED.source],
    ai: "수행평가 보고서입니다. 선생님이 준 조건과 채점 기준을 먼저 지켜야 합니다. 선생님은 과정과 이해를 확인하므로, 학생이 말로 설명하지 못할 문장이 없어야 합니다. AI를 쓴 과정은 밝혀야 합니다.",
  },
  slides: {
    needs: [NEED.number, NEED.source, NEED.qna],
    ai: "발표 자료(PPT) 대본입니다. 한 장에 할 말 하나, 화면 글은 짧게, 숫자 하나를 크게 보여 주는 것이 좋습니다. 화면에 적을 말과 입으로 할 말을 나누고, 선생님이 물어볼 질문에 답할 수 있어야 합니다.",
  },
  selfeval: {
    needs: [NEED.class, NEED.me, NEED.change],
    ai: "세부능력 및 특기사항을 위한 자기평가서입니다. 수업에서 한 활동, 내가 맡은 일, 스스로 품은 질문, 달라진 점이 구체적인 장면으로 보여야 합니다. " + RECORD,
  },
  setuk: {
    needs: [NEED.class, NEED.me, NEED.change],
    ai: "교과 세부능력 및 특기사항 자료입니다. 과목의 개념과 연결되고, 다른 학생과 바꿔 써도 되는 문장이 없어야 합니다. " + RECORD,
  },
  autonomy: {
    needs: [NEED.when, NEED.me, NEED.change],
    ai: "자율·자치활동 기록입니다. 학급이나 학교에서 어떤 문제를 보고, 어떤 의견을 내고, 어떻게 함께 바꿨는지가 보여야 합니다. 직책 이름보다 실제로 한 일이 중요합니다. " + RECORD,
  },
  club: {
    needs: [NEED.me, NEED.number, NEED.change],
    ai: "동아리활동 기록입니다. 동아리 소개가 아니라 이 학생이 맡은 일과 만든 결과, 실패하고 고친 과정이 보여야 합니다. " + RECORD,
  },
  career: {
    needs: [NEED.me, NEED.change, NEED.next],
    ai: "진로활동 기록입니다. 관심이 생긴 계기, 스스로 찾아본 것, 생각이 바뀐 점, 다음에 할 일이 이어져야 합니다. 직업 이름을 학생이 말한 것보다 좁혀서 정하지 마세요. " + RECORD,
  },
  behavior: {
    needs: [NEED.me],
    ai: "행동특성 참고 자료입니다. 성격을 나타내는 형용사보다 그 성격이 드러난 장면 하나가 필요합니다. " + RECORD,
  },
};

export function standardOf(kind: string): Standard & { label: string } {
  const k = kindOf(kind);
  return { label: k.label, needs: [], ai: "정해진 양식이 없는 문서입니다.", ...STANDARD[k.id] };
}

/** "2026-12" → "2026년 12월" */
export const updatedLabel = () => UPDATED.replace(/^(\d+)-0?(\d+)$/, "$1년 $2월");
