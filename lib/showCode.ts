import "server-only";
import { NextResponse } from "next/server";
import { jsonError } from "./api";
import { docOfCode } from "./deckStore";
import type { DocRow } from "./docs";
import { ipOf, tooMany } from "./limit";

/** 숫자 여섯 자리로 발표를 찾는다. 아무 숫자나 넣어 보는 것은 막는다 */
export function codeContext(headers: Headers, code: string): { doc: DocRow } | { error: NextResponse } {
  const doc = docOfCode(code);
  if (doc) return { doc };
  if (tooMany(`show:${ipOf(headers)}`, 20, 10) || tooMany("show", 2000, 10)) return { error: jsonError(429, "숫자를 너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요.") };
  return { error: jsonError(404, "맞는 발표가 없어요. 휴대폰에 뜬 숫자 여섯 자리를 다시 봐 주세요.") };
}
