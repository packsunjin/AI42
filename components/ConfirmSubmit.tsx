"use client";

/** 누르기 전에 한 번 더 묻는 제출 버튼 */
export default function ConfirmSubmit({ label, question, className = "btn" }: { label: string; question: string; className?: string }) {
  return (
    <button type="submit" className={className} onClick={(e) => { if (!confirm(question)) e.preventDefault(); }}>
      {label}
    </button>
  );
}
