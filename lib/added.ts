import { blockLines, isMarker } from "./blocks";
import { headingLines } from "./docView";
import { digits, numbersIn } from "./spoken";

/*
 * AI가 받은 글에 보탠 것 찾기. 학생이 적은 재료에 없는 숫자, 출처, 활동, 직업, 과목만 본다.
 * 거짓말이라고 하지 않고 "진짜야?"라고 묻는다 (lib/gaps.ts). 틀릴 수 있어서, 이름이 뚜렷한 것만 고른다.
 */

export type AddedKind = "수" | "출처" | "활동" | "직업" | "과목";
/** "수:37.5%" 처럼 적는다. 문서와 같이 저장된다 */
export type Added = `${AddedKind}:${string}`;

const NATIVE = "(?:열|스물|스무|서른|마흔|쉰)?(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉)|열|스무|서른|마흔|쉰";
const NUMBER = new RegExp(
  `(?<![A-Za-z\\d.,_/-])\\d[\\d,]*(?:\\.\\d+)?(?:[천만억]+)?\\s?(?:%p?|퍼센트|톤|℃|도(?![가-힣]{2})|배|점|원|초|분|시간|일|주|개월|월|년|번|회|명|개|마리|그루|장|권|살|쪽|mL|mm|cm|kg|mg|km|g|mV|V|L|m|Hz|ppm)?(?![A-Za-z\\d]|째|단계|학년|학기|차시|장\\s|강\\s)|(?<![가-힣])(?:${NATIVE})\\s(?:번|차례|명|개|시간|달|주|배)(?![가-힣]*째|\\s?(?:더|에))`,
  "g",
);

const PLACE = /[가-힣]{2,12}(?:대학교|연구소|연구팀|연구진|과학원|개발원|평가원|학회지?|협회|재단|공단)|[가-힣]{0,8}(?:관리청|기상청|통계청|환경부|교육부|복지부|안전처)|위키백과|나무위키|네이버|유튜브|구글|(?<![A-Za-z])(?:WHO|NASA|FAO|IPCC|UNESCO|OECD|KOSIS|RISS|Nature|Science|Wikipedia|YouTube|TED)(?![A-Za-z])/g;
const TITLE = /[『「《<〈][^『「《<〈〉>》」』\n]{2,40}[』」》>〉]|https?:\/\/[^\s)\]]+|(?<![\w.])(?:www\.)?[\w-]+\.(?:go\.kr|or\.kr|ac\.kr|co\.kr|com|org|net)(?![\w])/g;
const CITED = /\((?:[가-힣]{2,4}(?: 외| 등)?|[A-Z][a-z]+(?: et al\.?)?),? ?(?:19|20)\d\d\)|[가-힣A-Za-z]{2,12} ?\((?:19|20)\d\d\)/g;

/** 안 했는데 했다고 쓰면 곤란한 활동과 도구 */
const DID = /설문|인터뷰|면담|견학|답사|토론|토의|캠페인|봉사|공모전|대회|논문|시뮬레이션|코딩|파이썬|엑셀|회귀|표준편차|유의 ?수준|대조군|예비 ?실험|사전 ?조사|현장 ?조사|박물관|강연|특강|멘토|카드뉴스|동영상|챗봇|센서|아두이노|현미경|분광|항온기|인큐베이터|전자저울/g;
/** 재료에 이런 말이 있으면 한 것으로 본다 */
const ALSO: Record<string, RegExp> = {
  설문: /폼|물어|응답/, 면담: /인터뷰|여쭤|상담/, 인터뷰: /면담|여쭤/, 토론: /토의|의논|회의/, 토의: /토론|의논|회의/, 엑셀: /시트/, 코딩: /코드|파이썬|프로그램|엔트리/, 동영상: /영상|유튜브/, 전자저울: /저울/,
};

const JOB = /(?:[가-힣A-Za-z]{1,8} ?)?(?:연구원|연구자|과학자|공학자|개발자|엔지니어|프로그래머|사이언티스트|컨설턴트|디자이너|전문가|기획자|분석가|상담사|치료사|교사|간호사|수의사|약사|의사|변호사|검사|판사|기자|작가|경찰관|소방관|공무원|사육사|영양사|건축가|경영자|창업가|마케터|외교관|통역사|회계사|요리사|물리치료사|임상병리사|방사선사)(?=[가-힣]{0,3}(?:[\s,.]|$))/g;

const SUBJECT = /(?:통합과학|통합사회|생명과학|지구과학|물리학?|화학|확률과 통계|미적분|기하|수학|국어|영어|한국사|세계사|동아시아사|한국지리|세계지리|생활과 윤리|윤리와 사상|정치와 법|경제|사회·문화|정보|기술·가정|음악|미술|체육|보건|환경|심리학|논술|독서|문학|언어와 매체|화법과 작문)(?=[ⅠⅡI]* ?(?:시간|수업|교과|과목|단원))/g;

/** 소제목, 표, 사진, 빈칸을 뺀 글 */
function proseOf(text: string): string {
  const heads = headingLines(text);
  const blocks = blockLines(text);
  return text
    .split("\n")
    .filter((l, i) => !heads.has(i) && !blocks.has(i) && !isMarker(l))
    .map((l) => l.replace(/^\s*(?:[-•*·]|\(?\d{1,2}[.)](?!\d)|[①-⑳]|\d{1,2}단계\s*[:.]?)\s*/, "").replace(/\[[^\]\n]*\]/g, " "))
    .join("\n");
}

const flat = (s: string) => s.replace(/[\s'"‘’“”『』「」《》<>〈〉·]/g, "").toLowerCase();

/** 표에서 나온 숫자는 재료로 본다. 두 값의 차이도 계산한 것으로 본다 */
function known(facts: string): Set<string> {
  const nums = numbersIn(facts);
  const out = new Set(nums.map((n) => n.value));
  for (const a of nums) for (const b of nums) if (a.unit && a.unit === b.unit) out.add(String(Number(Math.abs(Number(a.value) - Number(b.value)).toFixed(3))));
  return out;
}

/** 곱해서 나온 개수. 10개씩 4개면 40개 */
function timesOf(facts: string): Set<string> {
  const nums = numbersIn(facts);
  return new Set(nums.flatMap((a, i) => nums.slice(i + 1).map((b) => String(Number(a.value) * Number(b.value)))));
}
const COUNTED = ["개", "명", "번", "회", "마리", "그루", "장", "권"];

/** facts: 학생이 적은 재료, draft: 받은 글이 들어간 뒤의 글 */
export function addedIn(facts: string, draft: string, today = new Date()): Added[] {
  const text = proseOf(draft);
  const have = known(facts);
  const times = timesOf(facts);
  const mine = flat(digits(facts));
  const out = new Set<Added>();
  const add = (kind: AddedKind, what: string) => {
    const w = what.trim();
    if (w && !mine.includes(flat(w))) out.add(`${kind}:${w}`);
  };
  // 출처 안의 숫자(연도, 주소)는 출처로만 묻는다
  let rest = text;
  for (const re of [TITLE, CITED, PLACE])
    rest = rest.replace(re, (m) => {
      add("출처", m);
      return " ";
    });
  for (const m of rest.matchAll(NUMBER)) {
    const n = numbersIn(m[0])[0];
    if (!n || (/[천만억]/.test(m[0]) ? facts.includes(m[0].trim()) : have.has(n.value)) || (Number(n.value) === 1 && n.unit !== "%") || (COUNTED.includes(n.unit) && times.has(n.value)) || (!n.unit && Number(n.value) <= 3) || (n.unit === "년" && Number(n.value) === today.getFullYear())) continue;
    add("수", m[0]);
  }
  for (const m of rest.matchAll(DID)) if (!ALSO[m[0]]?.test(facts)) add("활동", m[0]);
  for (const m of rest.matchAll(JOB)) if (!mine.includes(flat(m[0].split(" ").pop()!))) add("직업", m[0]);
  for (const m of rest.matchAll(SUBJECT)) add("과목", m[0]);
  const all = [...out];
  return all.filter((a) => !all.some((b) => b !== a && b.startsWith(a))); // "통계청(2023)"을 물으면 "통계청"은 안 묻는다
}

/** "수:37.5%" → ["수", "37.5%"] */
export const partsOf = (a: string): [AddedKind, string] => {
  const i = a.indexOf(":");
  return [a.slice(0, i) as AddedKind, a.slice(i + 1)];
};
