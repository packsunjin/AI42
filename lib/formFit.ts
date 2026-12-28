/*
 * 받은 양식(한글·워드 파일에서 꺼낸 글)을 문서 칸에 맞춘다. AI 없이 규칙으로.
 *   "탐구 동기 | (동기를 쓰시오)"  두 칸 표 줄   → "■ 탐구 동기" 칸, 오른쪽 안내는 빈 칸의 흐린 안내로
 *   "※ 500자 이내로 쓰시오"       안내 줄        → 바로 위 칸의 안내로 (글로는 안 넣는다), 칸 이름에 (500자 이내)
 *   "서론", "느낀 점:", "Ⅰ. 서론"  짧은 이름 줄   → 칸
 *   학번·이름처럼 여러 칸 표       그대로 둔다 (표 그대로 채운다)
 */
import { isHeading, limitOf } from "./docView";

/** 칸 이름 → 안내를 찾는 열쇠: 앞 번호·■·글자 수 조건을 뺀 이름 */
export const guideKey = (h: string) =>
  h
    .trim()
    .replace(/^(#{1,3}\s|\(?\d{1,2}[.)]\s*|[①-⑳]\s*|[■□●◆▶※]\s*|[가-하][.)]\s*|[IVX]{1,4}[.)]\s*|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ][.)]?\s*)/, "")
    .replace(/[(（[]?\s*(?:공백\s?(?:포함|제외)\s*)?\d{2,4}\s*자[^)）\]]*[)）\]]?/g, "")
    .replace(/[\s:：]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

/** 쓰는 법을 알려 주는 말 */
const GUIDE =
  /^\s*(※|＊|\*|☞|▶|►|<\s*예시?\s*>|\[\s*예시?\s*\]|예시?\s*[):：]|\(\s*예시?\s*[):：])|(쓰|적으|작성하|기재하|서술하|기술하|입력하|기록하|정리하|설명하|밝히|제시하|요약하|포함하|넣으)(시오|세요|십시오|십시요)|(써|적어|작성해|기재해|서술해|기술해|입력해|기록해|정리해|설명해|밝혀|제시해|요약해|넣어)\s?(주세요|주십시오|주시기)|(작성|기재|서술|기술|기록|입력)\s?(합니다|할\s?것|요망|바람)|(쓸|적을)\s?것|바랍니다|자\s?(이내|이하|내외)로/;
/** 비워 둔 자리 (○○○, ___, 빈 괄호) */
const BLANK = /^[\s_○●□.·…\-()[\]]*$/;
/** 표에 그대로 둘 신상 칸 */
const INFO = /^(학번|이름|성명|학년|반|번호|학년\s?반|학년\s?반\s?번호|날짜|일자|일시|제출일|제출\s?날짜|과목|교과|과목명|담당|담당\s?(교사|선생님|교수)|지도\s?교사|모둠|모둠명|모둠원|조|조원|팀|팀원|학교|학과|전공|기간|장소|작성자|작성일)$/;
/** 줄 하나로 된 칸 이름 */
const SECTION =
  /^(서론|본론|결론|요약|초록|목차|개요|참고\s?(문헌|자료)|출처|느낀\s?점|소감|배운\s?점|고찰|한계|제언|후속\s?탐구|자기\s?평가|평가|(탐구|연구|실험|활동|발표)\s?(주제|동기|목적|목표|방법|과정|내용|결과|결론|계획|소감|평가)|결과\s?및\s?(결론|고찰|해석)|(탐구|활동)\s?후\s?(느낀\s?점|소감))$/;

const isLabel = (t: string) => t.length >= 2 && t.length <= 30 && !/(다|요)[.!]?$/.test(t) && !/^[\d\s.\-/:년월일]+$/.test(t) && !BLANK.test(t);
const clean = (g: string) =>
  g
    .replace(/^\s*(※|＊|\*|☞|▶|►)\s*/, "")
    .replace(/^\s*[(（](.*)[)）]\s*$/, "$1")
    .trim();
/** 안내에 적힌 글자 수 조건 → 칸 이름 끝에 붙일 말 */
const limitIn = (g: string) => g.match(/(?:공백\s?(?:포함|제외)\s*)?\d{2,4}\s*자\s*(?:이내|이하|내외|이상|정도)?/)?.[0].replace(/\s+/g, " ");

export type Fitted = { body: string; guide: Record<string, string>; cells: number };

export function fitForm(text: string): Fitted {
  const out: string[] = [];
  const guide: Record<string, string> = {};
  let head = -1; // 지금 칸 이름 줄 (out 의 번호)
  let filled = false; // 지금 칸에 이미 글이 있나
  const open = (name: string, more = "") => {
    const t = name.trim();
    out.push(isHeading(t) ? t : "■ " + t.replace(/[\s:：]+$/, ""));
    head = out.length - 1;
    filled = false;
    if (more.trim()) note(more);
  };
  const note = (g: string) => {
    if (head < 0) return void out.push(g);
    const lim = limitIn(g);
    if (lim && !limitOf(out[head])) out[head] += ` (${lim})`;
    const k = guideKey(out[head]);
    const c = clean(g);
    if (c && !BLANK.test(c)) guide[k] = (guide[k] ? `${guide[k]} ${c}` : c).slice(0, 200);
  };
  const write = (l: string) => {
    out.push(l);
    if (l.trim()) filled = true;
  };
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (!l) {
      if (out.length && out[out.length - 1] !== "") out.push("");
      continue;
    }
    if (l.includes("\t")) {
      const cells = l.split("\t").map((c) => c.trim());
      const rest = cells.slice(1).filter(Boolean);
      // "탐구 동기 | 안내 또는 빈칸 또는 써 둔 글" 두 칸 줄은 칸으로. 신상 칸, "제출일 | 2011.00.00" 같은 값 표는 그대로
      const r = rest[0] ?? "";
      const ask = !r || BLANK.test(r) || GUIDE.test(r) || /^[(（].*[)）]$/.test(r) || r.length >= 40;
      if (isLabel(cells[0]) && !INFO.test(cells[0].replace(/\s+/g, " ")) && rest.length <= 1 && ask) {
        open(cells[0]);
        if (r && (GUIDE.test(r) || /^[(（].*[)）]$/.test(r))) note(r);
        else if (r && !BLANK.test(r)) write(r);
        out.push("");
        continue;
      }
      write(raw);
      continue;
    }
    if (isHeading(l) && !GUIDE.test(l)) {
      open(l);
      continue;
    }
    const colon = l.match(/^([^:：]{2,20})[:：]\s*(.*)$/);
    if (SECTION.test(guideKey(l)) || /^([IVX]{1,4}|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ])[.)]?\s+\S/.test(l) && l.length <= 40) {
      open(l);
      continue;
    }
    if (colon && isLabel(colon[1]) && !INFO.test(colon[1].trim()) && !/https?$/.test(colon[1])) {
      open(colon[1]);
      if (colon[2]) GUIDE.test(colon[2]) ? note(colon[2]) : write(colon[2]);
      continue;
    }
    // 칸 안의 안내 줄 (글을 쓰기 전에 나온 것만)
    if (head >= 0 && !filled && GUIDE.test(l)) {
      note(l);
      continue;
    }
    write(raw.replace(/\s+$/, ""));
  }
  // 칸 이름 바로 다음에 쓸 빈 줄이 있게 (양식 문서와 같은 모양)
  const body: string[] = [];
  out.forEach((l, i) => {
    body.push(l);
    if (isHeading(l) && i + 1 < out.length && out[i + 1] !== "") body.push("");
  });
  const cells = body.filter((l) => isHeading(l)).length;
  if (!cells) return { body: text, guide: {}, cells }; // 칸이 없는 글(쓰던 글)은 그대로
  return { body: body.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n", guide, cells };
}
