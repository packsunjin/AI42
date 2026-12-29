"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS: [string, string][] = [
  ["", "보고서"],
  ["/tasks", "할 일"],
  ["/files", "자료"],
  ["/map", "우주"],
  ["/contrib", "기여도"],
  ["/meet", "모일 시간"],
];

/** 모둠 탭 (밴드처럼). 지금 화면만 밑줄 */
export default function TeamTabs({ teamId }: { teamId: number }) {
  const path = usePathname();
  return (
    <nav className="ui-tabs team-tabs no-print" aria-label="모둠 메뉴">
      {TABS.map(([to, label]) => {
        const href = `/teams/${teamId}${to}`;
        return (
          <Link key={label} href={href} aria-current={path === href ? "page" : undefined}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
