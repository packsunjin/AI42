"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, GraduationCap, Home, Plug, Plus, Search, User } from "lucide-react";
import Logo from "./Logo";
import Avatar from "./Avatar";
import BellCount, { useUnread } from "./Bell";

type Team = { id: number; name: string; color: string };

/** 로그인한 화면의 틀: 컴퓨터는 왼쪽 줄, 폰은 아래 탭. 몰입 화면(main[data-full])에서는 CSS 가 숨긴다 */
export default function AppNav({ name, unread: initial, teams }: { name: string; unread: number; teams: Team[] }) {
  const path = usePathname() ?? "";
  const unread = useUnread(initial);
  const on = (href: string, exact = false) => (exact ? path === href : path === href || path.startsWith(href + "/")) ? ("page" as const) : undefined;
  const alarm = unread ? `알림 ${unread}개 안 읽음` : "알림";

  return (
    <>
      <nav className="app-side" aria-label="메뉴">
        <Link href="/teams" className="app-logo" aria-label="글자리 홈">
          <Logo />
        </Link>
        <Link href="/teams" aria-current={on("/teams", true)}>
          <Home size={20} aria-hidden /> 홈
        </Link>
        <Link href="/search" aria-current={on("/search")}>
          <Search size={20} aria-hidden /> 찾기
        </Link>
        <Link href="/notifications" aria-current={on("/notifications")} aria-label={alarm}>
          <Bell size={20} aria-hidden /> 알림
          <BellCount n={unread} />
        </Link>
        <Link href="/classes" aria-current={on("/classes")}>
          <GraduationCap size={20} aria-hidden /> 수업
        </Link>
        <p className="app-side-label">모둠</p>
        <div className="app-teams">
          {teams.map((t) => (
            <Link key={t.id} href={`/teams/${t.id}`} aria-current={on(`/teams/${t.id}`)}>
              <i style={{ background: t.color }} aria-hidden />
              <span>{t.name}</span>
            </Link>
          ))}
          <Link href="/teams#new" className="app-new">
            <Plus size={18} aria-hidden /> 새 모둠
          </Link>
        </div>
        <div className="app-side-foot">
          <Link href="/settings" aria-current={on("/settings")}>
            <Plug size={20} aria-hidden /> AI 연결
          </Link>
          <Link href="/me" aria-current={on("/me")} aria-label="내 계정">
            <Avatar name={name} />
            <span>{name}</span>
          </Link>
        </div>
      </nav>
      <nav className="app-tabs" aria-label="탭">
        <Link href="/teams" aria-current={on("/teams")}>
          <Home size={22} aria-hidden />
          <span>홈</span>
        </Link>
        <Link href="/search" aria-current={on("/search")}>
          <Search size={22} aria-hidden />
          <span>찾기</span>
        </Link>
        <Link href="/notifications" aria-current={on("/notifications")} aria-label={alarm}>
          <Bell size={22} aria-hidden />
          <span>알림</span>
          <BellCount n={unread} />
        </Link>
        <Link href="/me" aria-current={on("/me")} aria-label="내 계정">
          <User size={22} aria-hidden />
          <span>나</span>
        </Link>
      </nav>
    </>
  );
}
