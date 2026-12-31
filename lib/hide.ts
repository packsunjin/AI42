/*
 * 다른 AI에 보낼 글에서 사람을 알아볼 것을 가린다 (이름은 학생A, 학생B …).
 * 무늬는 lib/learnPii.ts 와 같은 것을 쓴다. 여기서는 어디를 가렸는지 낱낱이 알려 주고, 하나씩 되돌릴 수 있게 한다.
 */
import { fitJosa } from "./josa";
import { esc, nameForms, notSchool, PATTERNS, SHORT_SCHOOL } from "./learnPii";
import { schoolForms } from "./schoolName";

export type HideKind = "이름" | "번호" | "학교" | "메일" | "주소";
/** 가린 것 하나. key 가 같으면 같은 것 (같은 사람, 같은 번호) */
export type Hide = { key: string; kind: HideKind; what: string; as: string; n: number };
type Span = { from: number; to: number; key: string; kind: HideKind; what: string; as: string };
/** 가릴 사람. 이름만 주면 학생A, B … 차례, as 를 주면 그 이름표 (선생님 이름은 "선생님"). school: 우리 학교 이름 (줄임 꼴까지 [학교]) */
export type Person = string | { name: string; as: string } | { school: string };
const nameOf = (p: Person) => (typeof p === "string" ? p : "name" in p ? p.name : "");

const KIND: Record<string, HideKind> = { "[메일]": "메일", "[전화]": "번호", "[번호]": "번호", "[학교]": "학교", "[주소]": "주소" };
const ORDER: HideKind[] = ["이름", "번호", "학교", "주소", "메일"];
const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `${i + 1}`);
// 네 자리 학번 (2315: 2학년 3반 15번). 해(2024)와 헷갈리니 이름 바로 옆이나 "학번" 뒤일 때만
const ID4 = /(?<![\d.,])[1-3][1-9][0-4]\d(?![\d.,])/g;
const SAID_ID = /학번\s?[:은는이]?\s?(\d{4,6})(?!\d)/g;

function spans(text: string, names: Person[]): Span[] {
  const out: Span[] = [];
  const fixed = new Map<string, string>();
  for (const n of names) if (typeof n !== "string" && "name" in n && n.name.trim()) fixed.set(n.name.trim(), n.as);
  // 이름: 사람마다 성까지, 이름만, 영어 이름 낱낱
  const people = [...new Set(names.map((n) => nameOf(n).trim()).filter(Boolean))];
  const named: Span[] = [];
  people.forEach((full, p) => {
    for (const f of nameForms(full)) {
      const re = /^[가-힣]+$/.test(f) ? new RegExp(esc(f), "g") : new RegExp(`\\b${esc(f)}\\b`, "gi");
      for (const m of text.matchAll(re)) {
        const as = fixed.get(full) ?? "";
        let to = m.index + m[0].length;
        if (as) to += /^\s?(선생님|쌤)/.exec(text.slice(to))?.[0].length ?? 0; // "정하늘 선생님" → "선생님" 하나로
        named.push({ from: m.index, to, key: `이름:${p}`, kind: "이름", what: full.replace(/\s+/g, " "), as });
      }
    }
  });
  out.push(...named);
  // 우리 학교: 적어 둔 이름 그대로와 줄임 꼴 (한빛고등학교, 한빛고). 꼴이 달라도 한 학교는 key 하나
  for (const n of names) {
    if (typeof n === "string" || !("school" in n)) continue;
    const forms = schoolForms(n.school);
    if (!forms.length) continue;
    const re = new RegExp([...forms].sort((a, b) => b.length - a.length).map(esc).join("|"), "g");
    for (const m of text.matchAll(re)) out.push({ from: m.index, to: m.index + m[0].length, key: `학교:${forms[0]}`, kind: "학교", what: forms[0], as: "[학교]" });
  }
  for (const [re, tag] of PATTERNS) {
    const kind = KIND[tag];
    if (!kind) continue; // 링크와 @는 출처일 수 있어 그대로 둔다
    for (const m of text.matchAll(re)) out.push({ from: m.index, to: m.index + m[0].length, key: `${kind}:${m[0].replace(/\s+/g, "")}`, kind, what: m[0], as: tag });
  }
  for (const re of SHORT_SCHOOL)
    for (const m of text.matchAll(re)) if (!notSchool(m[0])) out.push({ from: m.index, to: m.index + m[0].length, key: `학교:${m[0]}`, kind: "학교", what: m[0], as: "[학교]" });
  for (const m of text.matchAll(SAID_ID)) {
    const at = m.index + m[0].length - m[1].length;
    out.push({ from: at, to: at + m[1].length, key: `번호:${m[1]}`, kind: "번호", what: m[1], as: "[번호]" });
  }
  for (const m of text.matchAll(ID4)) {
    const from = m.index, to = from + m[0].length;
    if (named.some((n) => (n.to <= from && from - n.to <= 3) || (n.from >= to && n.from - to <= 3)))
      out.push({ from, to, key: `번호:${m[0]}`, kind: "번호", what: m[0], as: "[번호]" });
  }
  // 겹치면 앞에서 시작하는 것, 같으면 긴 것
  out.sort((a, b) => a.from - b.from || b.to - a.to);
  const keep: Span[] = [];
  for (const s of out) if (!keep.length || s.from >= keep[keep.length - 1].to) keep.push(s);
  // 사람마다 나온 차례대로 학생A, 학생B … (글에 원래 있는 학생A 는 건너뛴다)
  const seen = new Map<string, string>();
  let i = 0;
  for (const s of keep) {
    if (s.kind !== "이름" || s.as) continue;
    if (!seen.has(s.key)) {
      while (text.includes(`학생${letter(i)}`)) i++;
      seen.set(s.key, `학생${letter(i++)}`);
    }
    s.as = seen.get(s.key)!;
  }
  return keep;
}

/**
 * 글 여러 조각(제목, 재료, 글 …)을 같은 이름표로 함께 가린다.
 * names: 모둠 사람과 내 이름. off: 되돌린 것의 key
 */
export function hideParts(parts: string[], names: Person[], off: ReadonlySet<string> = new Set()): { parts: string[]; hides: Hide[] } {
  const all = parts.map((p) => p.normalize("NFC")).join("\u0000"); // 무늬가 조각을 넘지 않게
  const found = spans(all, names);
  const hides = new Map<string, Hide>();
  let out = "", at = 0, word = ""; // word: 바로 앞에 넣은 이름표 (뒤 조사를 맞춘다: 서연이 → 학생B가)
  const piece = (t: string) => (word ? fitJosa(word, t) : t);
  for (const s of found) {
    const h = hides.get(s.key) ?? { key: s.key, kind: s.kind, what: s.what, as: s.as, n: 0 };
    h.n++;
    hides.set(s.key, h);
    out += piece(all.slice(at, s.from));
    const on = !off.has(s.key);
    out += on ? s.as : all.slice(s.from, s.to);
    word = on && s.kind === "이름" ? s.as : "";
    at = s.to;
  }
  out += piece(all.slice(at));
  return { parts: out.split("\u0000"), hides: [...hides.values()].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)) };
}

export const hideText = (text: string, names: Person[], off?: ReadonlySet<string>) => {
  const r = hideParts([text], names, off);
  return { text: r.parts[0], hides: r.hides };
};

/** "이름 3개, 번호 1개" */
export const hideCount = (hides: Hide[], off: ReadonlySet<string> = new Set()) =>
  ORDER.map((k) => [k, hides.filter((h) => h.kind === k && !off.has(h.key)).length] as const)
    .filter(([, n]) => n)
    .map(([k, n]) => `${k} ${n}개`)
    .join(", ");

/** AI가 써 준 글의 학생A, 학생B 를 다시 진짜 이름으로 */
export function unhide(text: string, hides: Hide[], off: ReadonlySet<string> = new Set()): string {
  let s = text;
  for (const h of hides) {
    if (h.kind !== "이름" || off.has(h.key) || !h.as.startsWith("학생")) continue; // "선생님"은 그대로 둔다
    const [first, ...rest] = s.split(h.as);
    s = first + rest.map((p) => (/^[A-Z0-9]/.test(p) ? h.as + p : h.what + fitJosa(h.what, p))).join("");
  }
  return s;
}
