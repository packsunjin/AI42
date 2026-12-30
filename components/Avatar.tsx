/** 모둠원 색 네 계열, 진한 것과 연한 것 (책상 네 개 로고와 같은 색 묶음) */
export const MEMBER_COLORS = ["#ff4d8d", "#ffb020", "#14c38e", "#3d7bff", "#ff8fb8", "#ffd166", "#6ee7c0", "#8eaaff"];

function hash(name: string) {
  let h = 0;
  for (const c of name) {
    h = Math.imul(h ^ c.charCodeAt(0), 0x9e3779b1);
    h ^= h >>> 15;
  }
  h = Math.imul(h ^ (h >>> 13), 0x85ebca6b);
  return (h ^ (h >>> 16)) >>> 0;
}
const slot = (name: string) => `--m${hash(name).toString(36)}`;

/** 이름에서 뽑은 제 색. 모둠 화면에서는 teamColors 가 정한 색이 먼저다 */
export const memberColor = (name: string) => `var(${slot(name)}, ${MEMBER_COLORS[hash(name) % 8]})`;

/** 한 모둠에서 네 명까지는 계열이, 여덟 명까지는 색이 겹치지 않게. 먼저 들어온 사람이 제 색을 쓰고, 겹친 사람만 옮긴다 */
export function teamColors(names: string[]) {
  const used: number[] = [];
  const css: Record<string, string> = { [slot("모둠원")]: "#9aa3bd" }; // 나간 사람
  for (const name of names) {
    const mine = MEMBER_COLORS.map((_, k) => (hash(name) + k) % 8);
    const i = mine.find((i) => used.every((u) => u % 4 !== i % 4)) ?? mine.find((i) => !used.includes(i)) ?? mine[0];
    used.push(i);
    css[slot(name)] = MEMBER_COLORS[i];
  }
  return css as React.CSSProperties;
}

/** 이름 첫 글자 + 고정 색. mark: 글자를 그림처럼 (CSS 로) 그려 단추 이름에 안 섞이게 */
export default function Avatar({ name, large = false, mark = false }: { name: string; large?: boolean; mark?: boolean }) {
  const i = name.trim().charAt(0) || "?";
  return (
    <span className={large ? "avatar avatar-lg" : "avatar"} style={{ "--c": memberColor(name), "--fg": "#1b1b1f" } as React.CSSProperties} data-i={mark ? i : undefined} aria-hidden>
      {mark ? null : i}
    </span>
  );
}
