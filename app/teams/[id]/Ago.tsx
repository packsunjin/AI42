"use client";

/** 얼마 전에 고쳤는지: 방금, 5분 전, 3시간 전, 2일 전. 일주일이 넘으면 날짜. SQLite UTC 시간을 받는다 */
export default function Ago({ value }: { value: string }) {
  const d = new Date(value.replace(" ", "T") + "Z");
  const s = (Date.now() - d.getTime()) / 1000;
  const label =
    s < 60 ? "방금"
    : s < 3600 ? `${Math.floor(s / 60)}분 전`
    : s < 86400 ? `${Math.floor(s / 3600)}시간 전`
    : s < 7 * 86400 ? `${Math.floor(s / 86400)}일 전`
    : d.toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
  return (
    <time dateTime={d.toISOString()} title={d.toLocaleString("ko-KR")} suppressHydrationWarning>
      {label}
    </time>
  );
}
