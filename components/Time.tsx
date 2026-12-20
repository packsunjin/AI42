"use client";

/** SQLite stores UTC "YYYY-MM-DD HH:MM:SS"; show it in the viewer's local time. */
export default function Time({ value, short = false }: { value: string; short?: boolean }) {
  const d = new Date(value.replace(" ", "T") + "Z");
  const text = short
    ? d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <time dateTime={d.toISOString()} suppressHydrationWarning>
      {text}
    </time>
  );
}
