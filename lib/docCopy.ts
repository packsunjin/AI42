// 이 기기에 남겨 두는 문서 사본 (브라우저). 서버가 바뀌거나 인터넷이 끊겨서 서버에 없는 글이 생기면 여기서 되살린다.

import { box } from "./box";

const PREFIX = "ai42-doc:";
const KEEP = 3 * 86400_000; // 사흘 지난 사본은 지운다

/** mine: 이 문서에서 내가 쓴 편집기 번호들. 되살릴 때 누구 글인지 섞이지 않게 같이 둔다 */
export type Copy = { t: number; state: string; mine: number[] };

/** 문서 번호가 같아도 만든 때가 다르면 다른 문서다 (DB를 새로 만들었을 때) */
export const copyKey = (userId: number, docId: number, created: string) => `${PREFIX}${userId}:${docId}:${created}`;

const keys = () => Object.keys(box()).filter((k) => k.startsWith(PREFIX));
const read = (key: string): Copy | null => {
  try {
    const c = JSON.parse(box().getItem(key) ?? "null") as Copy | null;
    return c && typeof c.state === "string" && Array.isArray(c.mine) ? c : null;
  } catch {
    return null;
  }
};

export function readCopy(key: string): Copy | null {
  try {
    for (const k of keys()) if (Date.now() - (read(k)?.t ?? 0) > KEEP) box().removeItem(k);
    return read(key);
  } catch {
    return null; // 저장소를 막아 둔 브라우저
  }
}

export function writeCopy(key: string, copy: Copy) {
  for (let i = 0; i < 20; i++) {
    try {
      box().setItem(key, JSON.stringify(copy));
      return;
    } catch {
      // 자리가 없으면 오래된 다른 문서 사본부터 지운다
      try {
        const old = keys().filter((k) => k !== key).sort((a, b) => (read(a)?.t ?? 0) - (read(b)?.t ?? 0))[0];
        if (!old) return;
        box().removeItem(old);
      } catch {
        return;
      }
    }
  }
}

/** 로그아웃: 같이 쓰는 컴퓨터에 글과 적던 답이 남지 않게 */
export function dropCopies() {
  try {
    sessionStorage.clear();
    Object.keys(localStorage).filter((k) => /^(ai42-doc|geuljari-)/.test(k)).forEach((k) => localStorage.removeItem(k));
  } catch {}
}
