import type { ReactNode } from "react";

/**
 * 옆 칸 탭 안의 한 묶음 (문서 화면). 탭이 접고 펴는 일을 하니 여기서는 제목과 내용만.
 * want 는 예전 접는 칸에서 쓰던 것. 이제는 늘 펼쳐 있다 (#id 로 오면 DocEditor 가 그 탭을 연다)
 */
export default function Fold({ id, className = "", title, children }: {
  id?: string;
  className?: string;
  want?: boolean;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className={`fold ${className}`}>
      <div className="fold-head">{title}</div>
      {children}
    </section>
  );
}
