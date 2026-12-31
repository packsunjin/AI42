/**
 * 생기부(NEIS) 글자 수 세기. NEIS는 바이트로 제한한다:
 * 한글 등 비영문 3바이트, 영문·숫자·공백·기호 1바이트, 줄바꿈(엔터) 2바이트.
 */
export function countText(text: string) {
  let bytes = 0;
  let chars = 0;
  let noSpace = 0;
  for (const ch of text) {
    if (ch === "\r") continue;
    chars++;
    if (!/\s/.test(ch)) noSpace++;
    if (ch === "\n") bytes += 2;
    else bytes += ch.charCodeAt(0) < 128 ? 1 : 3;
  }
  return { chars, noSpace, bytes };
}

/**
 * 생기부에 적으면 안 되는 것들 (2026학년도 기재요령 '작성 시 유의사항'을 간추림, 출처는 lib/record.ts 위).
 * 탐구 보고서 자체에는 써도 되지만, 선생님께 낼 생기부 재료에 들어가면 빼야 한다.
 */
const UNI = "서울대|연세대|고려대|성균관대|한양대|서강대|중앙대|경희대|이화여대|한국외대|부산대|경북대|카이스트|포스텍";
const RULES: { re: RegExp; why: string }[] = [
  { re: /(교외|외부|전국|국제|세계)\s*[가-힣]*\s*(대회|경진대회|공모전)|올림피아드|경시대회|공모전/g, why: "교외 대회 참여·수상은 적을 수 없어요. 행사라고 바꿔 써도 안 돼요." },
  { re: /(?<![가-힣])(?!체육대회)[가-힣]{0,6}대회(?!의실)/g, why: "대회 참여·성적은 교내라도 수상경력 칸 말고는 적을 수 없어요." },
  { re: /(?<![가-힣])(최우수상|우수상|장려상|금상(?!첨화)|은상|입상|표창장|감사장|공로상)|수상(?:했|하여|함\.|실적|경력)|(?<![가-힣])상(?:장)?을\s*(?:받|수상)/g, why: "수상 실적은 특기사항에 적을 수 없어요." },
  {
    re: /토익|토플|텝스|토셀|오픽|아이엘츠|(?<![A-Za-z])(TOEIC|TOEFL|TEPS|HSK|JLPT|JPT|DELF|TOSEL|IELTS|OPIc|TOPIK)(?![A-Za-z])|어학\s*(시험|성적|점수)|인증\s*시험/gi,
    why: "공인 어학시험·인증시험 참여와 성적은 적을 수 없어요.",
  },
  { re: /소논문/g, why: "소논문은 과제 탐구 계열 과목 세특 말고는 적을 수 없어요." },
  { re: /논문|학회|학술지/g, why: "논문 투고·게재, 학회 발표는 적을 수 없어요. 읽은 자료라면 '연구 자료'로 바꿔요." },
  { re: /특허|실용신안|상표\s*(출원|등록)|(?:출원|등록)한\s*디자인|(책|도서|저서|시집)[을를]?\s*(출간|출판)|출간/g, why: "특허 등 지식재산권, 책 출간 사실은 적을 수 없어요." },
  {
    re: /(부모|아버지|어머니|아빠|엄마|부친|모친|삼촌|이모|고모|외삼촌|할아버지|친척)(님)?(의|께서)?\s*(직업|직장|회사|직위|지위)|(의사|변호사|교수|판사|검사|대표|사장|회장|국회의원)(이신|인|로 일하시는)\s*(부모님?|아버지|어머니|삼촌|이모|고모|외삼촌|할아버지)/g,
    why: "부모·친인척의 직업이나 사회·경제적 지위를 드러내면 안 돼요.",
  },
  {
    re: new RegExp(`[가-힣]{2,10}대학교|(?:${UNI})(?![가-힣]*(?:공원|입구|장경|병원역))|(?<![A-Za-z])(KAIST|POSTECH|MIT|Harvard|Stanford)(?![A-Za-z])|하버드|스탠퍼드`, "g"),
    why: "특정 대학 이름은 적을 수 없어요. (대학 연계 활동도 이름은 빼요)",
  },
  { re: /학원(?!물)|과외(?!\s*활동)|인강|사교육/g, why: "사교육 기관·강사 이름 등 사교육 관련 내용은 적을 수 없어요." },
  { re: /장학생|장학금/g, why: "장학생·장학금 관련 내용은 적을 수 없어요." },
  { re: /어학\s*연수|유학(?!\s*사상|자|\s*경전)|해외\s*(봉사|연수|캠프|탐방|체험)/g, why: "어학연수 등 해외 활동 실적은 적을 수 없어요." },
];

export type Flag = { start: number; end: number; text: string; why: string };

export function checkRecord(text: string): Flag[] {
  const out: Flag[] = [];
  for (const { re, why } of RULES) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) if (m[0]) out.push({ start: m.index!, end: m.index! + m[0].length, text: m[0], why });
  }
  // 겹치는 표시는 앞에서 시작한(같으면 긴) 하나만 남긴다
  out.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: Flag[] = [];
  for (const f of out) if (!kept.length || kept[kept.length - 1].end <= f.start) kept.push(f);
  return kept;
}

/** 못 쓰는 말 대신 쓸 말. 수상, 부모 직업, 사교육처럼 바꿔 말해도 안 되는 것은 null (문장째 빼야 함) */
export function safeWord(bad: string): string | null {
  if (/^(논문|학술지)$/.test(bad)) return "연구 자료";
  if (/대학교$|^(KAIST|POSTECH|MIT|Harvard|Stanford|하버드|스탠퍼드)$/.test(bad) || new RegExp(`^(${UNI})$`).test(bad)) return "대학";
  if (/^(토익|토플|텝스|토셀|오픽|아이엘츠|TOEIC|TOEFL|TEPS|TOSEL|IELTS|OPIc)$/i.test(bad)) return "영어";
  if (/^HSK$/i.test(bad)) return "중국어";
  if (/^(JLPT|JPT)$/i.test(bad)) return "일본어";
  if (/^DELF$/i.test(bad)) return "프랑스어";
  return null;
}

/* 앞말 받침에 따라 달라지는 조사 [받침 있음, 받침 없음] */
const JOSA = [["을", "를"], ["은", "는"], ["과", "와"], ["으로", "로"], ["이", "가"]];

/** 못 쓰는 말을 바꾸고, 뒤에 붙은 조사도 맞춘다 (논문을 → 연구 자료를) */
export function replaceFlag(text: string, f: Flag, word: string) {
  let rest = text.slice(f.end);
  const code = (word.charCodeAt(word.length - 1) - 0xac00) % 28; // 0 = 받침 없음, 8 = ㄹ
  for (const [a, b] of JOSA) {
    const now = [a, b].find((j) => rest.startsWith(j) && !/^[가-힣]/.test(rest.slice(j.length)));
    if (!now) continue;
    rest = (code === 0 || (a === "으로" && code === 8) ? b : a) + rest.slice(now.length);
    break;
  }
  return text.slice(0, f.start) + word + rest;
}

/** 못 쓰는 말이 든 문장을 통째로 뺀다 */
export function dropSentence(text: string, f: Flag) {
  const before = text.slice(0, f.start);
  const start = Math.max(before.lastIndexOf(". ") + 1, before.lastIndexOf("\n") + 1, 0);
  const stop = text.slice(f.end).search(/[.!?](\s|$)|\n/);
  const end = stop < 0 ? text.length : f.end + stop + (text[f.end + stop] === "\n" ? 0 : 1);
  return (text.slice(0, start) + text.slice(end)).trim();
}
