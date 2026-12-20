"use client";

/** SQLite는 UTC "YYYY-MM-DD HH:MM:SS"로 저장한다. 보는 사람의 현지 시간으로 보여준다. */
export default function Time({ value }: { value: string }) {
  const d = new Date(value.replace(" ", "T") + "Z");
  return (
    <time dateTime={d.toISOString()} suppressHydrationWarning>
      {d.toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
    </time>
  );
}
