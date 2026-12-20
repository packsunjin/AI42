/** 이름 첫 글자 + 이름에서 뽑은 고정 색 */
export default function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span className={large ? "avatar avatar-lg" : "avatar"} style={{ "--h": h } as React.CSSProperties} aria-hidden>
      {name.trim().charAt(0) || "?"}
    </span>
  );
}
