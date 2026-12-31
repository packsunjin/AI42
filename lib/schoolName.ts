/*
 * 학교 이름 하나 → 글에서 가릴 꼴들 (브라우저에서도 쓴다).
 * 첫째는 대표 이름. "한빛고등학교" → 한빛고등학교, 한빛 고등학교, 한빛고교, 한빛고
 * "서울과학고등학교" → … 서울과학고, 서울과고 / "한빛여자고등학교" → … 한빛여고
 */
const KIND: [RegExp, string[]][] = [
  [/여자고등학교$/, ["여자고등학교", "여자고", "여고"]],
  [/과학고등학교$/, ["과학고등학교", "과학고", "과고"]],
  [/외국어고등학교$/, ["외국어고등학교", "외국어고", "외고"]],
  [/국제고등학교$/, ["국제고등학교", "국제고"]],
  [/예술고등학교$/, ["예술고등학교", "예술고", "예고"]],
  [/체육고등학교$/, ["체육고등학교", "체육고", "체고"]],
  [/고등학교$/, ["고등학교", "고교", "고"]],
  [/여자중학교$/, ["여자중학교", "여중"]],
  [/중학교$/, ["중학교"]],
];
// 줄여 적은 이름은 먼저 길게: 한빛고 → 한빛고등학교, 한빛여고 → 한빛여자고등학교, 서울과고 → 서울과학고등학교
const LONG: [RegExp, string][] = [
  [/여고$/, "여자고등학교"],
  [/과고$/, "과학고등학교"],
  [/외고$/, "외국어고등학교"],
  [/예고$/, "예술고등학교"],
  [/여중$/, "여자중학교"],
  [/(?<!등학)(?:고교|고)$/, "고등학교"],
];

export function schoolForms(raw: string): string[] {
  const full = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  let flat = full.replace(/\s/g, "");
  if (flat.length < 3) return [];
  const out = new Set([flat, full]);
  for (const [re, to] of LONG)
    if (re.test(flat)) {
      flat = flat.replace(re, to);
      break;
    }
  out.add(flat);
  for (const [re, ends] of KIND) {
    const m = re.exec(flat);
    if (!m) continue;
    const base = flat.slice(0, m.index);
    if (base.length < 2) return []; // "고등학교" 만 적었거나 한 글자 이름: 다른 말과 헷갈린다
    for (const e of ends) {
      out.add(base + e);
      if (e.length > 2) out.add(`${base} ${e}`);
    }
    break;
  }
  return [flat, ...[...out].filter((f) => f !== flat)]; // 첫째가 대표 이름 (가린 것 목록에 보인다)
}
