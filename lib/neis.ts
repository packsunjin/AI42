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
