"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Bell, GraduationCap, Home, PanelLeft, Plug, Plus, Search, User } from "lucide-react";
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
  const router = useRouter();

  // 홈의 새 모둠, 코드로 들어가기로 오면 그 칸에 바로 쓴다
  useEffect(() => {
    addEventListener("hashchange", aim);
    const t = setTimeout(aim, 50);
    return () => {
      removeEventListener("hashchange", aim);
      clearTimeout(t);
    };
  }, [path]);

  // Ctrl/Cmd+B 왼쪽 줄 접기, Ctrl/Cmd+K 찾기
  useEffect(() => {
    label();
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.isComposing) return;
      // 몰입 화면(문서)과 글 고치는 칸에서는 그 화면의 단축키(굵게, 링크)에 맡긴다
      if (document.querySelector("main[data-full]") || (e.target as HTMLElement)?.closest?.("[contenteditable=true]")) return;
      const k = e.key.toLowerCase();
      if (k === "b") {
        e.preventDefault();
        fold();
      } else if (k === "k") {
        e.preventDefault();
        const q = document.querySelector<HTMLInputElement>('form[role=search] input[name="q"]');
        if (q) {
          q.focus();
          q.select();
        } else router.push("/search");
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [router]);

  return (
    <>
      <nav className="app-side" aria-label="메뉴">
        <div className="app-side-top">
          <Link href="/teams" className="app-logo" aria-label="글자리 홈">
            <Logo />
          </Link>
          <button type="button" className="app-fold" onClick={fold} title="메뉴 접기 (Ctrl+B)" aria-label="메뉴 접기">
            <PanelLeft size={20} aria-hidden />
          </button>
        </div>
        <Link href="/teams" aria-current={on("/teams", true)} title="홈">
          <Home size={20} aria-hidden /> <span>홈</span>
        </Link>
        <Link href="/search" aria-current={on("/search")} title="찾기 (Ctrl+K)">
          <Search size={20} aria-hidden /> <span>찾기</span>
        </Link>
        <Link href="/notifications" aria-current={on("/notifications")} aria-label={alarm} title={alarm}>
          <Bell size={20} aria-hidden /> <span>알림</span>
          <BellCount n={unread} />
        </Link>
        <Link href="/classes" aria-current={on("/classes")} title="수업">
          <GraduationCap size={20} aria-hidden /> <span>수업</span>
        </Link>
        <p className="app-side-label">모둠</p>
        <div className="app-teams">
          {teams.map((t) => (
            <Link key={t.id} href={`/teams/${t.id}`} aria-current={on(`/teams/${t.id}`)} title={t.name}>
              <i style={{ background: t.color }} aria-hidden />
              <span>{t.name}</span>
            </Link>
          ))}
          <Link href="/teams#new" className="app-new" title="새 모둠" onClick={() => setTimeout(aim, 50)}>
            <Plus size={18} aria-hidden /> <span>새 모둠</span>
          </Link>
        </div>
        <div className="app-side-foot">
          <Link href="/settings" aria-current={on("/settings")} title="AI 연결">
            <Plug size={20} aria-hidden /> <span>AI 연결</span>
          </Link>
          <Link href="/me" aria-current={on("/me")} aria-label="내 계정" title={name}>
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

/** 왼쪽 줄 접기/펴기. 다음에 열 때도 그대로 (layout.tsx 의 SIDE_FIRST 가 먼저 읽는다) */
function fold() {
  const h = document.documentElement;
  const on = h.dataset.side !== "fold";
  if (on) h.dataset.side = "fold";
  else delete h.dataset.side;
  label();
  try {
    if (on) localStorage.setItem("geuljari-side", "fold");
    else localStorage.removeItem("geuljari-side");
  } catch {}
}

/** 접기 단추 이름을 지금 상태에 맞춘다 */
function label() {
  const on = document.documentElement.dataset.side === "fold";
  const b = document.querySelector<HTMLButtonElement>(".app-fold");
  if (!b) return;
  b.setAttribute("aria-label", on ? "메뉴 펴기" : "메뉴 접기");
  b.setAttribute("aria-expanded", String(!on));
  b.title = on ? "메뉴 펴기 (Ctrl+B)" : "메뉴 접기 (Ctrl+B)";
}

/** 주소의 #new, #join 칸의 첫 입력에 커서 */
function aim() {
  const h = location.hash;
  if (h === "#new" || h === "#join") document.querySelector<HTMLInputElement>(`${h} input:not([type=hidden])`)?.focus();
}
