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

/** chars: 공백 뺀 글자 수, all: 공백까지 센 글자 수 (학교 양식은 보통 공백 포함, 표와 사진은 안 센다) */
export type Section = { line: number; title: string; chars: number; all: number; limit: { min: number; max: number } | null };

/** 소제목마다 그 아래에 쓴 글자 수 */
export function sections(text: string): Section[] {
  const out: Section[] = [];
  const skip = blockLines(text);
  text.split("\n").forEach((l, i) => {
    if (isHeading(l)) out.push({ line: i, title: l.trim().replace(/^#{1,3}\s/, ""), chars: 0, all: 0, limit: limitOf(l) });
    else if (out.length) {
      out[out.length - 1].chars += l.replace(/\s/g, "").length;
      if (!skip.has(i)) out[out.length - 1].all += l.trim().length;
    }
  });
  return out;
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
