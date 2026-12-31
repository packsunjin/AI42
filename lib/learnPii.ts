/*
 * 학습용 글에서 사람을 알아볼 수 있는 것을 가린다. 브라우저에서 한 번, 서버에서 한 번 더 돈다.
 * 애매하면 가린다. ai/learn/merge.py 의 PII 와 같은 무늬를 쓴다 (하나를 고치면 둘 다).
 */

// 두 글자 성
const SUR2 = ["남궁", "제갈", "선우", "독고", "황보", "사공", "서문", "동방", "어금", "망절"];
// "…고"로 끝나지만 학교가 아닌 말
const NOT_SCHOOL = new Set(["최고", "참고", "사고", "보고", "광고", "경고", "신고", "창고", "재고", "선고", "원고", "금고", "공고", "수고", "연고", "그리고", "최초", "도중", "집중", "수업중", "실험중", "하고", "제고", "투고", "고고"]);

export const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 이름 하나 → 가릴 말: 성까지, 이름만 (두 글자 이상일 때) */
export function nameForms(full: string): string[] {
  const n = full.replace(/\s+/g, "").trim();
  if (n.length < 2 || n === "탈퇴한사람") return [];
  const out = [n];
  if (/^[가-힣]{3,5}$/.test(n)) out.push(n.slice(SUR2.includes(n.slice(0, 2)) && n.length > 3 ? 2 : 1));
  for (const w of full.trim().split(/\s+/)) if (w.length >= 2 && w !== n) out.push(w); // 영어 이름 낱낱
  return out;
}

export const PATTERNS: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[메일]"],
  [/https?:\/\/\S+|www\.\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|kr|io|me|ly|gl|site|app)(?:\/\S*)?/gi, "[링크]"],
  [/@[^\s@]{1,30}/g, "[언급]"],
  [/(?:\+82[-.\s]?|0)1[016789][-.\s]?\d{3,4}[-.\s]?\d{4}|0\d{1,2}[-.\s]\d{3,4}[-.\s]\d{4}/g, "[전화]"],
  // 학교 이름: …고등학교, …중학교, …초등학교, …대학교, …고교
  [/[가-힣A-Za-z0-9]+\s?(?:여자|과학|외국어|국제|예술|체육)?\s?(?:고등학교|중학교|초등학교|대학교|고교)/g, "[학교]"],
  // 주소: 시·도 + 구·군, 길·로 + 번지, 동·호
  [/[가-힣]{1,6}(?:특별시|광역시|특별자치시|특별자치도|시|도)\s[가-힣]{1,6}(?:구|군|시)(?:\s[가-힣0-9]{1,8}(?:동|읍|면|로|길))?(?:\s?\d{1,4}(?:-\d{1,4})?)?/g, "[주소]"],
  [/[가-힣0-9]{1,10}(?:로|길)\s?\d{1,4}(?:-\d{1,4})?(?:번길)?(?=$|[\s,.)])(?!\s?(?:개|명|번|회|배|가지|등|위|점|초|분|시간|도|일|주|cm|mm|m|kg|g|%))/g, "[주소]"],
  [/\d{1,4}\s?동\s?\d{1,4}\s?호/g, "[주소]"],
  // 학번처럼 보이는 것
  [/\d{1,2}\s?반\s?\d{1,2}\s?번/g, "[번호]"],
  [/(?<![\d.,])\d{5,}(?![\d.,])(?!\s?(?:원|명|개|회|배|%|년|km|m|g|kg|mL|ml|L|Hz|BPM|bpm))/g, "[번호]"],
];

/** 줄임 학교 이름 "한빛고 2학년", "서울여고에서" — 뒤에 학교 말이 올 때만. 중·초는 "수업중에서" 때문에 더 좁게 */
export const SHORT_SCHOOL = [
  /[가-힣]{1,8}(?:여고|고)(?=\s?(?:[1-3]\s?학년|재학|출신)|에서|에\s?다니|학생|선생님|교사|동아리|교복)/g,
  /[가-힣]{1,8}(?:여중|중|초)(?=\s?(?:[1-6]\s?학년|재학|출신)|학생|에\s?다니|교복)/g,
];
/** 줄임 학교 이름처럼 보여도 학교가 아닌 말 */
export const notSchool = (m: string) => NOT_SCHOOL.has(m) || /(?:하|했|되|됐|있|없|았|었)고$/.test(m);
function shortSchool(s: string) {
  const hide = (m: string) => (notSchool(m) ? m : "[학교]");
  return SHORT_SCHOOL.reduce((t, re) => t.replace(re, hide), s);
}

/** 가린 글. names: 모둠 사람(선생님 포함)과 내 이름 */
export function scrub(text: string, names: string[] = []): string {
  let s = text.normalize("NFC");
  for (const [re, tag] of PATTERNS) s = s.replace(re, tag);
  s = shortSchool(s);
  const forms = [...new Set(names.flatMap(nameForms))].sort((a, b) => b.length - a.length);
  for (const f of forms) {
    const re = /^[가-힣]+$/.test(f) ? new RegExp(esc(f), "g") : new RegExp(`\\b${esc(f)}\\b`, "gi");
    s = s.replace(re, "[이름]");
  }
  return s;
}
