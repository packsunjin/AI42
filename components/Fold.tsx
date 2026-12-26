"use client";
import { useEffect, useState, type ReactNode } from "react";

/**
 * 접어 두는 칸 (문서 오른쪽 도구). 제목 한 줄만 보이고 누르면 펼친다.
 * want 가 참이 되면 스스로 펼치고 (쓸 때가 됐을 때), 한 번 펼친 건 사람이 접을 때까지 그대로 둔다.
 * 알림이나 완성본에서 주소 끝 #id 로 들어오면 그 칸을 펼친다 (#spell, #comments …).
 */
export default function Fold({ id, className = "", want = false, title, children }: {
  id?: string;
  className?: string;
  want?: boolean;
  title: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(want);
  useEffect(() => {
    if (want) setOpen(true);
  }, [want]);
  useEffect(() => {
    if (!id) return;
    const go = () => location.hash === "#" + id && setOpen(true);
    go();
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, [id]);
  return (
    <details id={id} className={`card fold ${className}`} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}
