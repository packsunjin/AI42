/** 희망 진로 목록과 저장 열쇠 (lib/topics.ts 가 다시 내보낸다). 브라우저로 가는 코드라서 주제 데이터와 따로 둔다 */
export const CAREERS = [
  "의학", "간호", "약학", "수의학", "생명공학", "컴퓨터공학", "인공지능", "전자공학", "기계공학", "건축",
  "환경공학", "화학공학", "천문우주", "경영", "경제", "법학", "정치외교", "교육", "심리학", "사회복지",
  "언론", "디자인", "어문학", "식품영양", "체육",
];

/** 이 브라우저에 둔 진로 (lib/gaps.ts 가 같은 이름으로 읽는다) */
export const CAREER_KEY = "ai42-career";

/** 저장된 진로 글("의학, 컴퓨터공학")을 두 개까지 */
export const careersOf = (s: string | null | undefined) =>
  [...new Set((s ?? "").split(/\s*[,，/]\s*/).map((x) => x.trim()).filter(Boolean))].slice(0, 2);
