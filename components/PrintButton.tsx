"use client";

/** 브라우저 인쇄 창을 연다 (여기서 "PDF로 저장"도 할 수 있다) */
export default function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()}>
      인쇄 / PDF로 저장
    </button>
  );
}
