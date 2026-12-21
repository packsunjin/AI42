import type { LucideIcon } from "lucide-react";

/** 칸 제목 앞 작은 색 칩. 색은 모둠원 색 묶음에서 칸마다 하나 */
export default function HeadIcon({ icon: Icon, color }: { icon: LucideIcon; color: string }) {
  return (
    <span className="h-ic" style={{ "--c": color } as React.CSSProperties} aria-hidden>
      <Icon size={15} strokeWidth={2.4} />
    </span>
  );
}
