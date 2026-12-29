"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** 화면 가운데 뜨는 창 (휴대폰에서는 아래에서 올라온다). Esc 나 바깥을 누르면 닫힌다.
    body 에 붙인다: 문서 화면의 숨은 탭 안에서 열어도 보이게 */
export default function Sheet({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDialogElement>(null);
  const down = useRef(false);
  useEffect(() => {
    const el = box.current!;
    if (!el.open) el.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, []);
  return createPortal(
    <dialog
      ref={box}
      className={wide ? "sheet sheet-wide" : "sheet"}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // 안에서 드래그하다가 밖에서 손을 떼도 닫히지 않게, 바깥에서 누르기 시작했을 때만
      onPointerDown={(e) => (down.current = e.target === e.currentTarget)}
      onClick={(e) => e.target === e.currentTarget && down.current && onClose()}
    >
      <div className="sheet-in">
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="btn-sm btn-ghost" onClick={onClose}>닫기</button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}
