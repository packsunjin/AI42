/** 모둠원 색: 이름에서 뽑은 고정 색 (책상 네 개 로고와 같은 색 묶음) */
export const MEMBER_COLORS = ["#ff4d8d", "#ffb020", "#14c38e", "#3d7bff", "#ff7a3d", "#12b5cb", "#c66bff", "#9ccc3d"];

export function memberColor(name: string) {
  let h = 0;
  for (const c of name) {
    h = Math.imul(h ^ c.charCodeAt(0), 0x9e3779b1);
    h ^= h >>> 15;
  }
  h = Math.imul(h ^ (h >>> 13), 0x85ebca6b);
  h ^= h >>> 16;
  return MEMBER_COLORS[(h >>> 0) % MEMBER_COLORS.length];
}

/** 이름 첫 글자 + 고정 색 */
export default function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span className={large ? "avatar avatar-lg" : "avatar"} style={{ "--c": memberColor(name), "--fg": "#1b1b1f" } as React.CSSProperties} aria-hidden>
      {name.trim().charAt(0) || "?"}
    </span>
  );
}
