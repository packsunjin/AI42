// 편집기 화면용 순수 함수 (브라우저). 소제목 찾기, 목차, 글자마다 쓴 사람.
import { blockLines, isMarker } from "./blocks";
import { HEADING_LINES } from "./templates";
import { diff } from "./textDiff";

/** 채워 넣으라고 비워 둔 자리: [ ], [비행 시간 입력] */
export const BLANK_WORD = /^[\s_○?.…-]*$|입력|기입|작성|채우|채워|넣기|적기|추가|필요|수치|예시/;

/** 학교 양식의 글자 수 조건: "(50~100자)", "300자 이내" → { min, max } */
export function limitOf(title: string): { min: number; max: number } | null {
  const m = title.match(/(?:(\d{2,4})\s*자?\s*[~∼～–-]\s*)?(\d{2,4})\s*자(?![가-힣]*료)\s*(이상)?/);
  if (!m) return null;
  return m[3] ? { min: Number(m[2]), max: Infinity } : { min: Number(m[1] ?? 0), max: Number(m[2]) };
}

/** 양식 소제목이거나, "1. 서론", "■ 결과", "# 제목" 같은 줄 */
export function isHeading(line: string): boolean {
  const t = line.trim();
  if (!t || isMarker(t)) return false;
  if (t.includes("\t") && !/^(\(?\d{1,2}[.)]|[①-⑳]|[■□●◆▶※]|[가-하][.)])\t[^\t]*$/.test(t)) return false; // 표의 한 줄
  if (t.length <= 150 && /^(\(?\d{1,2}[.)]|[①-⑳]|[■□●◆▶※])/.test(t) && /\d{2,4}\s*자[^가-힣]{0,2}(이내|이하|내외|정도|이상|까지)?\s*[)\]]?\.?$/.test(t)) return true;
  if (t.length > 45) return false;
  if (HEADING_LINES.has(t)) return true;
  if (t.startsWith("[") && BLANK_WORD.test(t.slice(1, -1))) return false;
  return /^(#{1,3}\s|\d{1,2}[.)]\s|[■□●◆▶※]\s?|[가-하][.)]\s|\[[^\]]{1,20}\]$)/.test(t);
}

/** 소제목 모양: "1. " 끼리, "■" 끼리, 양식 소제목끼리 같다. 모양이 다르면 큰 제목과 작은 제목 사이다 */
export const HEADING_STYLE = (t: string) =>
  HEADING_LINES.has(t.trim()) ? "양식" : (t.trim().match(/^(#+|\(?\d{1,2}[.)]|[①-⑳]|[■□●◆▶※]|[가-하][.)]|\[)/)?.[0] ?? "").replace(/\d+/, "1").replace(/[①-⑳]/, "①").replace(/[가-하]/, "가");

const SENTENCE_END = /(다|요|까)[.!]?\s*$|[함음임됨]\.\s*$/;
/** 줄 앞 번호: "3) 콩" → { 모양, 3 }. 가나다와 ①②③도 센다 */
function numberOf(l: string | undefined) {
  const m = l?.match(/^\s*(?:\(?(\d{1,2})[.)](?!\d)|([①-⑳])|([가나다라마바사아자차카타파하])[.)])\s*\S/);
  if (!m || HEADING_LINES.has(l!.trim()) || limitOf(l!) !== null) return null;
  return { style: HEADING_STYLE(l!), n: m[1] ? Number(m[1]) : m[2] ? m[2].charCodeAt(0) - 9311 : "가나다라마바사아자차카타파하".indexOf(m[3]) + 1 };
}

/**
 * 소제목 줄 번호들. 줄 하나만 보면 "1. 콩을 물에 담그기"가 소제목인지 순서인지 모르니 앞뒤까지 본다.
 * 번호 줄이 바로 이어지고, 그중에 문장이 있거나 이미 다른 모양의 소제목 아래면 순서를 적은 것이다.
 */
export function headingLines(text: string): Set<number> {
  const lines = text.split("\n");
  const out = new Set<number>();
  let first = "";
  for (let i = 0; i < lines.length; i++) {
    const a = numberOf(lines[i]);
    let j = a ? i + 1 : i;
    for (let b = numberOf(lines[j]); a && b && b.style === a.style && b.n === a.n + (j - i); b = numberOf(lines[j])) j++;
    const steps = j - i > 1 && (lines.slice(i, j).some((l) => SENTENCE_END.test(l) || /(?<![동계시용일경단분무도연공])기\s*$/.test(l)) || (first !== "" && HEADING_STYLE(first) !== HEADING_STYLE(lines[i])));
    for (let k = i; k < Math.max(j, i + 1); k++) if (!steps && isTitle(lines[k])) out.add(k);
    if (j > i) i = j - 1;
    if (!first && out.size) first = lines[[...out][0]];
  }
  return out;
}
/** 문장으로 끝나는 줄은 "1. 전극을 꽂는다"처럼 생겨도 소제목이 아니다 */
const isTitle = (l: string) => isHeading(l) && (limitOf(l) !== null || !SENTENCE_END.test(l.trim()));

/** chars: 공백 뺀 글자 수, all: 공백까지 센 글자 수 (학교 양식은 보통 공백 포함, 표와 사진은 안 센다) */
export type Section = { line: number; title: string; chars: number; all: number; limit: { min: number; max: number } | null };

/** 소제목마다 그 아래에 쓴 글자 수 */
export function sections(text: string): Section[] {
  const out: Section[] = [];
  const skip = blockLines(text);
  const heads = headingLines(text);
  text.split("\n").forEach((l, i) => {
    if (heads.has(i)) out.push({ line: i, title: l.trim().replace(/^#{1,3}\s/, ""), chars: 0, all: 0, limit: limitOf(l) });
    else if (out.length) {
      out[out.length - 1].chars += l.replace(/\s/g, "").length;
      if (!skip.has(i)) out[out.length - 1].all += l.trim().length;
    }
  });
  return out;
}

/** AI가 대신 쓰면 안 되는 칸. 우리 기록으로 채운다 */
export const OURS = /AI 활용/;

/** 몇 칸 가운데 몇 칸을 채웠나. 작은 제목만 거느린 큰 제목과 앱이 채워 주는 칸은 안 센다 */
export function filledOf(secs: Section[]) {
  const mine = secs.filter((s, i) => s.chars || !(OURS.test(s.title) || (secs[i + 1] && HEADING_STYLE(secs[i + 1].title) !== HEADING_STYLE(s.title))));
  return { n: mine.filter((s) => s.chars).length, of: mine.length };
}

/**
 * 글자마다 쓴 사람(Yjs 편집기 번호). ytext 는 서버와 맞춘 글, value 는 지금 화면의 글
 * (한글 조합 중이면 조금 다르다) — 다른 부분은 나(me)로 채운다.
 */
export function ownersOf(clients: number[], ytext: string, value: string, me: number): number[] {
  if (ytext === value) return clients;
  const [pos, del, ins] = diff(ytext, value);
  return [...clients.slice(0, pos), ...Array(ins.length).fill(me), ...clients.slice(pos + del)];
}

/** 칸마다 누가 몇 글자를 썼는지, 많이 쓴 순. id 가 null 이면 아무도 직접 쓰지 않은 글(AI가 쓴 글, 가져온 글). 소제목이 없는 글은 통째로 한 칸 */
export type Share = { title: string; all: number; by: { id: number | null; n: number }[] };
export function sharesOf(runs: { text: string; userId: number | null }[]): Share[] {
  const text = runs.map((r) => r.text).join("");
  const owner = runs.flatMap((r) => Array<number | null>(r.text.length).fill(r.userId));
  const heads = headingLines(text);
  const out: { title: string; by: Map<number | null, number> }[] = heads.size ? [] : [{ title: "", by: new Map() }];
  let at = 0;
  text.split("\n").forEach((line, i) => {
    if (heads.has(i)) out.push({ title: line.trim().replace(/^#{1,3}\s/, ""), by: new Map() });
    else if (out.length) {
      const { by } = out[out.length - 1];
      for (let j = 0; j < line.length; j++) if (/\S/.test(line[j])) by.set(owner[at + j], (by.get(owner[at + j]) ?? 0) + 1);
    }
    at += line.length + 1;
  });
  return out.map(({ title, by }) => ({
    title,
    all: [...by.values()].reduce((a, b) => a + b, 0),
    by: [...by].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n),
  }));
}
/** 이 칸을 쓴 사람들: 사람이 쓴 글자 가운데 3분의 1 넘게, 적어도 15자. fixed: 절반 넘게 AI가 쓴 글이거나 가져온 글이라 고치기만 했을 때 */
export function writersOf(s: Share): { ids: number[]; fixed: boolean } {
  const own = s.by.filter((b): b is { id: number; n: number } => b.id !== null);
  const sum = own.reduce((n, b) => n + b.n, 0);
  return { ids: own.filter((b) => b.n >= 15 && b.n * 3 >= sum).map((b) => b.id), fixed: sum * 2 < s.all };
}

/** 아직 아무것도 안 쓴 글인지 (양식만 있어도). lib/request.ts 에서도 내보낸다 */
export function isBlank(text: string): boolean {
  const secs = sections(text);
  return text.split("\n").slice(0, secs[0]?.line).every((l) => !l.trim()) && secs.every((s) => !s.chars || OURS.test(s.title));
}
