"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, ChevronDown, GraduationCap, Home, Menu, NotebookText, PanelLeft, Plug, Plus, Search, SquarePen } from "lucide-react";
import Logo from "./Logo";
import AccountMenu from "./AccountMenu";
import BellCount, { useUnread } from "./Bell";
import Palette, { openPalette } from "./Palette";
import TeamRowMenu from "./TeamRowMenu";
import { useDemo } from "./Demo";

const MINE = ["/record", "/story", "/check", "/interview", "/reading", "/me/record", "/me/summary", "/topics", "/calendar"];

type Team = { id: number; name: string; color: string; owner?: boolean; description?: string };
type Doc = { id: number; title: string; team_id: number };

/** 로그인한 화면의 틀: 컴퓨터는 왼쪽 줄, 폰은 위 줄 + 왼쪽에서 나오는 같은 줄. 몰입 화면(main[data-full])에서는 CSS 가 숨긴다 */
export default function AppNav({ name, email = "", unread: initial, teams, docs = [] }: { name: string; email?: string; unread: number; teams: Team[]; docs?: Doc[] }) {
  const path = usePathname() ?? "";
  const unread = useUnread(initial);
  const on = (href: string, exact = false) => (exact ? path === href : path === href || path.startsWith(href + "/")) ? ("page" as const) : undefined;
  const head = { "/teams": "홈", "/settings": "설정", "/search": "찾기", "/notifications": "알림", "/classes": "수업", "/topics": "주제 찾기", "/calendar": "달력", "/record": "내 기록", "/record/fit": "세특 맞추기", "/record/activity": "창체 기록", "/story": "탐구 흐름", "/story/sky": "진로 별자리", "/interview": "면접 준비", "/reading": "독서 기록", "/check": "점검표", "/help": "도움말" }[path];
  // 내 기록 한 줄이 맡는 화면들 (/record 가 모아 보여 준다)
  const inMine = MINE.some((h) => path === h || path.startsWith(h + "/"));
  const alarm = unread ? `알림 ${unread}개 안 읽음` : "알림";
  const [open, setOpen] = useState(false);
  const demo = useDemo(); // 둘러보기: 새 보고서, 새 모둠 단추 없음
  const side = useRef<HTMLElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const [shut_, setShut] = useState<number[] | null>(null); // null: 아직 안 읽음 (그동안은 app/layout.tsx 가 넣은 #shut-first 가 접어 둔다)
  const [kbd, setKbd] = useState("Ctrl+K");

  // 접어 둔 모둠, Mac 이면 ⌘K
  useEffect(() => {
    try {
      setShut(JSON.parse(localStorage.getItem("geuljari-shut") ?? "[]"));
    } catch {
      setShut([]);
    }
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setKbd("⌘K");
  }, []);

  // 읽은 것이 화면에 그려진 뒤에 미리 접어 둔 것을 지운다
  useEffect(() => {
    if (shut_) document.getElementById("shut-first")?.remove();
  }, [shut_]);

  function toggle(id: number) {
    const was = shut_ ?? [];
    const next = was.includes(id) ? was.filter((x) => x !== id) : [...was, id];
    setShut(next);
    try {
      localStorage.setItem("geuljari-shut", JSON.stringify(next));
    } catch {}
  }

  // 폰 서랍: 화면이 바뀌면 닫는다
  useEffect(() => setOpen(false), [path]);

  // 열면 첫 칸에 커서, Tab 은 안에서만 돌고 Esc 로 닫는다
  useEffect(() => {
    if (!open) return;
    const h = document.documentElement;
    h.dataset.drawer = "open";
    const els = () => [...(side.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])].filter((e) => e.offsetParent);
    els()[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        shut();
      } else if (e.key === "Tab") {
        const all = els();
        if (!all.length) return;
        const i = all.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) {
          e.preventDefault();
          all[all.length - 1].focus();
        } else if (!e.shiftKey && i === all.length - 1) {
          e.preventDefault();
          all[0].focus();
        }
      }
    };
    addEventListener("keydown", key);
    return () => {
      removeEventListener("keydown", key);
      delete h.dataset.drawer;
    };
  }, [open]);

  function shut() {
    setOpen(false);
    menu.current?.focus();
  }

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
        openPalette();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  return (
    <>
      <header className="app-top">
        <button ref={menu} type="button" className="app-top-btn" aria-label="메뉴" aria-expanded={open} aria-controls="app-side" onClick={() => setOpen(true)}>
          <Menu size={22} aria-hidden />
          {unread > 0 && <span className="app-top-dot" aria-hidden />}
        </button>
        <Link href="/teams" className="app-top-logo" aria-label="글자리 홈">
          <Logo />
        </Link>
        {!demo && (
          <Link href="/teams#start" className="app-top-btn" aria-label="새 보고서" onClick={() => setTimeout(aim, 50)}>
            <SquarePen size={20} aria-hidden />
          </Link>
        )}
      </header>
      {open && <div className="app-scrim" aria-hidden onClick={shut} />}
      <nav
        ref={side}
        id="app-side"
        className="app-side"
        aria-label="메뉴"
        data-open={open || undefined}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a[href]")) setOpen(false);
        }}
      >
        <div className="app-side-top">
          <Link href="/teams" className="app-logo" aria-label="글자리 홈">
            <Logo />
          </Link>
          <button type="button" className="app-fold" onClick={fold} data-tip="메뉴 접기" data-key="Ctrl+B" aria-label="메뉴 접기">
            <PanelLeft size={18} aria-hidden />
          </button>
        </div>
        {!demo && (
          <Link href="/teams#start" className="app-start" data-tip="새 보고서" onClick={() => setTimeout(aim, 50)}>
            <SquarePen size={16} aria-hidden /> <span>새 보고서</span>
          </Link>
        )}
        <Link href="/teams" aria-current={on("/teams", true)} data-tip="홈">
          <Home size={16} aria-hidden /> <span>홈</span>
        </Link>
        <Link
          href="/search"
          aria-current={on("/search")}
          data-tip="찾기"
          data-key="Ctrl+K"
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey) return;
            e.preventDefault();
            openPalette();
          }}
        >
          <Search size={16} aria-hidden /> <span>찾기</span>
          <span className="app-key" aria-hidden>
            {kbd}
          </span>
        </Link>
        <Link href="/notifications" aria-current={on("/notifications")} aria-label={alarm} data-tip={alarm}>
          <Bell size={16} aria-hidden /> <span>알림</span>
          <BellCount n={unread} />
        </Link>
        <Link href="/classes" aria-current={on("/classes")} data-tip="수업">
          <GraduationCap size={16} aria-hidden /> <span>수업</span>
        </Link>
        <Link href="/record" aria-current={inMine ? "page" : undefined} data-tip="내 기록">
          <NotebookText size={16} aria-hidden /> <span>내 기록</span>
        </Link>
        <p className="app-side-label">모둠</p>
        <div className="app-teams">
          {teams.map((t) => {
            const mine = docs.filter((d) => d.team_id === t.id);
            const show = mine.length > 0 && !shut_?.includes(t.id);
            return (
              <div key={t.id} className="app-team" data-team={t.id}>
                <div className="app-team-row">
                  {mine.length > 0 ? (
                    <button type="button" className="app-team-fold" aria-expanded={show} aria-label={`${t.name} ${show ? "접기" : "펴기"}`} onClick={() => toggle(t.id)}>
                      <ChevronDown size={14} aria-hidden />
                    </button>
                  ) : (
                    <span className="app-team-fold" aria-hidden />
                  )}
                  <Link href={`/teams/${t.id}`} aria-current={on(`/teams/${t.id}`)} title={t.name}>
                    <i style={{ background: t.color }} aria-hidden />
                    <span>{t.name}</span>
                  </Link>
                  <TeamRowMenu id={t.id} name={t.name} owner={t.owner} description={t.description} />
                </div>
                {show && (
                  <div className="app-team-docs">
                    {mine.map((d) => (
                      <Link key={d.id} href={`/docs/${d.id}`} aria-current={on(`/docs/${d.id}`)} title={d.title}>
                        <span>{d.title}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {!demo && (
            <Link href="/teams#new" className="app-new" data-tip="새 모둠" onClick={() => setTimeout(aim, 50)}>
              <Plus size={16} aria-hidden /> <span>새 모둠</span>
            </Link>
          )}
        </div>
        <div className="app-side-foot">
          <Link href="/settings?s=ai" data-tip="AI 연결">
            <Plug size={16} aria-hidden /> <span>AI 연결</span>
          </Link>
          <AccountMenu name={name} email={email} />
        </div>
      </nav>
      {head && <header className="app-head">{head}</header>}
      <Palette teams={teams} />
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
  b.dataset.tip = on ? "메뉴 펴기" : "메뉴 접기";
}

/** 주소의 #start, #new, #join 칸의 첫 입력에 커서 (접힌 칸이면 편다) */
function aim() {
  const h = location.hash;
  if (h !== "#start" && h !== "#new" && h !== "#join") return;
  const box = document.querySelector(h)?.closest("details");
  if (box) box.open = true;
  document.querySelector<HTMLInputElement>(`${h} input:not([type=hidden])`)?.focus();
}
