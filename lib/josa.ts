// 낱말 끝소리에 맞는 조사. 숫자와 단위도 읽는 소리로 본다 (3번을, 12초를, 5g을, 30%를).

/** 받침 번호: 없으면 0, 한글이 아니면 -1. ㄴ=4 ㄹ=8 ㅁ=16 ㅂ=17 ㅄ=18 ㅆ=20 */
export const jong = (ch = "") => {
  const c = ch.charCodeAt(0) - 0xac00;
  return c >= 0 && c < 11172 ? c % 28 : -1;
};

const DIGIT = [21, 8, 0, 16, 0, 0, 1, 8, 8, 0];

function lastSound(word: string): number {
  const w = word.replace(/\([^()]*\)$/, "").replace(/["'”’)\]\s]+$/, "");
  const ch = w[w.length - 1] ?? "";
  if (/\d/.test(ch)) return DIGIT[Number(ch)];
  if (/\d\s?(k|m)?g$/.test(w)) return 16; // 그램
  if (/[lL]$/.test(w) && !/\d\s?m?[lL]$/.test(w)) return 8;
  if (/[mM]$/.test(w) && !/\d\s?[ckm]?m$/.test(w)) return 16;
  if (/[nN]$/.test(w)) return 4;
  return Math.max(0, jong(ch));
}

const PAIRS = [["을", "를"], ["은", "는"], ["과", "와"], ["으로", "로"], ["이", "가"], ["이었", "였"], ["이라", "라"]];

/** word 뒤에 오는 글(rest)의 조사를 word 에 맞춘다: ("코스모스", "을 읽고") → "를 읽고" */
export function fitJosa(word: string, rest: string): string {
  const code = lastSound(word);
  for (const [a, b] of PAIRS) {
    const more = a === "이었" || a === "이라"; // 뒤에 말이 이어지는 것
    const now = [a, b].find((j) => rest.startsWith(j) && (more || !/^[가-힣]/.test(rest.slice(j.length))));
    if (now) return (code === 0 || (a === "으로" && code === 8) ? b : a) + rest.slice(now.length);
  }
  return rest;
}

/** 따옴표로 감싼 이름과 조사: ("물벼룩 보고서", "을") → "물벼룩 보고서"를 */
export const quoted = (name: string, josa: string) => `"${name}"${fitJosa(name, josa)}`;

/** 틀에 낱말 넣기: ("{}이/가 맡았다", "민수") → "민수가 맡았다" */
export const fillFrame = (frame: string, word: string) =>
  frame.replace(/\{\}(?:([가-힣]+)\/[가-힣]+)?/g, (_, j?: string) => word + (j ? fitJosa(word, j) : ""));
