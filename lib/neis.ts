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
 * 생기부에 적으면 안 되는 것들 (학교생활기록부 기재요령의 기재 금지 사항을 간추림).
 * 탐구 보고서 자체에는 써도 되지만, 선생님께 낼 생기부 재료에 들어가면 빼야 한다.
 */
const RULES: { re: RegExp; why: string }[] = [
  { re: /(교외|외부|전국|국제)\s*(대회|경진대회|공모전)|올림피아드|경시대회/g, why: "교외 대회·수상 실적은 적을 수 없어요." },
  { re: /토익|토플|텝스|TOEIC|TOEFL|TEPS|HSK|JLPT|DELF|TOSEL|토셀|어학\s*(시험|성적|점수)/gi, why: "공인 어학시험 성적은 적을 수 없어요." },
  { re: /논문|학회|학술지|소논문\s*(게재|발표)|출판|특허|발명\s*(대회|출원)/g, why: "논문·학회 발표·출판·특허는 적을 수 없어요." },
  { re: /(부모|아버지|어머니|아빠|엄마|부친|모친)(님)?(의)?\s*(직업|직장|회사|직위)/g, why: "부모의 직업·지위는 적을 수 없어요." },
  {
    re: /[가-힣]{2,10}대학교|서울대|연세대|고려대|카이스트|KAIST|포스텍|POSTECH|하버드|MIT|스탠퍼드/g,
    why: "특정 대학 이름은 적을 수 없어요. (대학 연계 활동도 이름은 빼요)",
  },
  { re: /학원|과외|인강|사교육/g, why: "사교육 관련 내용은 적을 수 없어요." },
  { re: /어학\s*연수|해외\s*(봉사|연수|캠프)/g, why: "해외 활동 실적은 적을 수 없어요." },
];

export type Flag = { start: number; end: number; text: string; why: string };

export function checkRecord(text: string): Flag[] {
  const out: Flag[] = [];
  for (const { re, why } of RULES) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) out.push({ start: m.index!, end: m.index! + m[0].length, text: m[0], why });
  }
  return out.sort((a, b) => a.start - b.start);
}
