// 편집기 화면용 순수 함수 (브라우저). 소제목 찾기, 목차, 글자마다 쓴 사람.
import { HEADING_LINES } from "./templates";
import { diff } from "./textDiff";

/** 양식 소제목이거나, "1. 서론", "■ 결과", "# 제목" 같은 줄 */
export function isHeading(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 45) return false;
  if (HEADING_LINES.has(t)) return true;
  return /^(#{1,3}\s|\d{1,2}[.)]\s|[■□●◆▶※]\s?|[가-하][.)]\s|\[[^\]]{1,20}\]$)/.test(t);
}

export type Section = { line: number; title: string; chars: number };

/** 소제목마다 그 아래에 쓴 글자 수 (공백 빼고) */
export function sections(text: string): Section[] {
  const out: Section[] = [];
  text.split("\n").forEach((l, i) => {
    if (isHeading(l)) out.push({ line: i, title: l.trim().replace(/^#{1,3}\s/, ""), chars: 0 });
    else if (out.length) out[out.length - 1].chars += l.replace(/\s/g, "").length;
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
