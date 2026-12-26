import { dday } from "@/lib/tasks";

/** 마감까지 남은 날. 오늘이거나 지났으면 눈에 띄게 */
export default function Dday({ due }: { due: string }) {
  const d = dday(due);
  return <b className={"dday " + (d.startsWith("D+") ? "late" : d === "D-day" ? "today" : "")}>{d}</b>;
}
