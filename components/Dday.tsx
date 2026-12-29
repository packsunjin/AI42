import { dday } from "@/lib/tasks";

/** 마감까지 남은 날. 오늘이거나 지났으면 눈에 띄게 */
export default function Dday({ due }: { due: string }) {
  const d = dday(due);
  return <span className={"ui-pill dday " + (d.startsWith("D+") ? "late is-red" : d === "D-day" ? "today is-hl" : "")}>{d}</span>;
}
