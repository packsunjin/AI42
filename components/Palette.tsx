"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BookOpen,
  CalendarDays,
  CheckSquare,
  CircleHelp,
  ClipboardCheck,
  FileText,
  GitBranch,
  GraduationCap,
  Home,
  Lightbulb,
  ListChecks,
  LogIn,
  MessageCircle,
  MessageSquare,
  MessagesSquare,
  NotebookText,
  Paperclip,
  PenLine,
  Plug,
  Plus,
  Search,
  Settings,
  Shapes,
  Sparkles,
  SquarePen,
  type LucideIcon,
} from "lucide-react";

type Team = { id: number; name: string; color: string };
type Hit = { kind: string; title: string; text: string; link: string; team: string };
type Item = { group: string; label: string; meta?: string; href: string; color?: string; icon?: LucideIcon; keys?: string };

const ACTIONS: Item[] = [
  { group: "바로 가기", label: "새 보고서", href: "/teams#start", icon: SquarePen, keys: "문서 만들기 쓰기 시작" },
  { group: "바로 가기", label: "새 모둠", href: "/teams#new", icon: Plus, keys: "팀 만들기" },
  { group: "바로 가기", label: "코드로 들어가기", href: "/teams#join", icon: LogIn, keys: "초대 코드 참여 팀" },
];
/** 모든 화면. keys 는 학생이 칠 법한 다른 말 (찾기에만 쓰고 보이지 않는다) */
const PAGES: Item[] = [
  { label: "홈", href: "/teams", icon: Home, keys: "모둠 목록 처음 메인" },
  { label: "알림", href: "/notifications", icon: Bell, keys: "소식 댓글 멘션" },
  { label: "수업", href: "/classes", icon: GraduationCap, keys: "반 선생님 과제 수행평가" },
  { label: "내 기록", href: "/record", icon: NotebookText, keys: "기록 모음 생기부 허브" },
  { label: "내 탐구 흐름", href: "/story", icon: GitBranch, keys: "탐구 흐름 이어지는 후속 보고서 타임라인" },
  { label: "내 활동 모음", href: "/me/record", icon: ListChecks, keys: "활동 기여 내가 한 일 기록" },
  { label: "독서 기록", href: "/reading", icon: BookOpen, keys: "책 독서 읽은 책 참고 도서" },
  { label: "생기부 점검표", href: "/check", icon: ClipboardCheck, keys: "점검 체크 생기부 학생부 입학사정관" },
  { label: "세특 맞추기", href: "/record/fit", icon: PenLine, keys: "세특 과목 세부능력 특기사항 바이트 NEIS 나이스" },
  { label: "창체 기록", href: "/record/activity", icon: Shapes, keys: "창체 창의적 체험활동 자율 자치 동아리 진로활동 특기사항" },
  { label: "면접 준비", href: "/interview", icon: MessagesSquare, keys: "면접 질문 답변 연습 대입" },
  { label: "진로 별자리", href: "/story/sky", icon: Sparkles, keys: "진로 별자리 꿈 전공 학과" },
  { label: "주제 찾기", href: "/topics", icon: Lightbulb, keys: "주제 추천 아이디어 탐구 주제" },
  { label: "수행평가 달력", href: "/calendar", icon: CalendarDays, keys: "달력 일정 마감 내는 날 시험 캘린더" },
  { label: "찾기", href: "/search", icon: Search, keys: "검색 모두 찾기" },
  { label: "설정", href: "/settings", icon: Settings, keys: "계정 진로 비밀번호 프로필" },
  { label: "AI 연결", href: "/settings?s=ai", icon: Plug, keys: "AI 키 연결 인공지능" },
  { label: "도움말", href: "/help", icon: CircleHelp, keys: "도움 사용법 질문" },
].map((p) => ({ ...p, group: "화면" }));
const KIND_ICON: Record<string, LucideIcon> = { 문서: FileText, "할 일": CheckSquare, 채팅: MessageSquare, 댓글: MessageCircle, 자료: Paperclip };

/** 찾기 창을 연다 (Ctrl+K, 왼쪽 줄의 찾기) */
export const openPalette = () => dispatchEvent(new Event("palette"));

/** 가운데에 뜨는 찾기 창: 위는 입력, 아래는 결과. 화살표로 고르고 Enter 로 연다 */
export default function Palette({ teams }: { teams: Team[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const show = () => {
      const d = ref.current;
      if (!d || d.open) return input.current?.select();
      back.current = document.activeElement as HTMLElement | null;
      setQ("");
      setAt(0);
      d.showModal();
      setOpen(true);
      input.current?.focus();
    };
    addEventListener("palette", show);
    return () => removeEventListener("palette", show);
  }, []);

  // 칠 때마다 찾는다 (조금 멈췄을 때)
  useEffect(() => {
    if (!open) return;
    const c = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q.trim())}`, { signal: c.signal })
        .then((r) => (r.ok ? r.json() : { hits: [] }))
        .then((j) => setHits(j.hits ?? []))
        .catch(() => {});
    }, q ? 150 : 0);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [q, open]);

  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    const flat = (t: string) => t.toLowerCase().replace(/\s+/g, "");
    const has = (t: string) => !s || flat(t).includes(flat(s)); // 띄어쓰기는 보지 않는다 (세특맞추기 = 세특 맞추기)
    const list: Item[] = [
      ...teams.filter((t) => has(t.name)).map((t) => ({ group: "모둠", label: t.name, href: `/teams/${t.id}`, color: t.color })),
      ...hits.map((h) => ({ group: h.kind === "문서" ? "보고서" : h.kind, label: (h.kind === "채팅" || h.kind === "댓글") && h.text ? `${h.title}: ${h.text}` : h.title, meta: h.team, href: h.link, icon: KIND_ICON[h.kind] ?? FileText })),
      ...PAGES.filter((p) => has(`${p.label} ${p.keys}`)),
      ...ACTIONS.filter((a) => has(`${a.label} ${a.keys}`)),
    ];
    if (s) list.push({ group: "", label: `"${q.trim()}" 모두 찾기`, href: `/search?q=${encodeURIComponent(q.trim())}`, icon: Search });
    return list;
  }, [q, hits, teams]);

  useEffect(() => setAt(0), [q]);
  const cur = Math.min(at, items.length - 1);

  // 고른 줄이 보이게
  useEffect(() => {
    ref.current?.querySelector(`#pal-${cur}`)?.scrollIntoView({ block: "nearest" });
  }, [cur]);

  const close = () => ref.current?.close();
  const go = (it?: Item) => {
    if (!it) return;
    close();
    if (it.href.startsWith("/api/")) location.assign(it.href);
    else router.push(it.href);
    // 같은 화면의 #new 같은 칸에도 커서가 가게 (AppNav 가 hashchange 를 듣는다)
    if (it.href.includes("#")) setTimeout(() => dispatchEvent(new HashChangeEvent("hashchange")), 80);
  };

  const key = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const n = items.length;
    if (!n) return;
    if (e.key === "ArrowDown") setAt((cur + 1) % n);
    else if (e.key === "ArrowUp") setAt((cur - 1 + n) % n);
    else if (e.key === "Home" && e.ctrlKey) setAt(0);
    else if (e.key === "End" && e.ctrlKey) setAt(n - 1);
    else if (e.key === "Enter") go(items[cur]);
    else return;
    e.preventDefault();
  };

  let last = "";
  return (
    <dialog
      ref={ref}
      className="palette"
      aria-label="찾기"
      onClose={() => {
        setOpen(false);
        back.current?.focus?.();
      }}
      onClick={(e) => e.target === ref.current && close()}
      onKeyDown={(e) => {
        // 브라우저가 Esc 닫기를 건너뛸 때도 닫히게
        if (e.key === "Escape" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          close();
        }
      }}
    >
      <div className="pal-box">
        <label className="pal-input">
          <Search size={18} aria-hidden />
          <input
            ref={input}
            type="search"
            name="q"
            value={q}
            maxLength={50}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={key}
            placeholder="모둠, 보고서, 화면 찾기"
            aria-label="찾을 말"
            role="combobox"
            aria-expanded="true"
            aria-controls="pal-list"
            aria-activedescendant={items.length ? `pal-${cur}` : undefined}
            autoComplete="off"
            enterKeyHint="go"
          />
          <kbd>Esc</kbd>
        </label>
        <ul id="pal-list" role="listbox" aria-label="결과" className="pal-list">
          {items.map((it, i) => {
            const head = it.group && it.group !== last ? it.group : "";
            last = it.group;
            return [
              head && (
                <li key={`h${i}`} role="presentation" className="pal-group">
                  {head}
                </li>
              ),
              <li
                key={i}
                id={`pal-${i}`}
                role="option"
                aria-selected={i === cur}
                className="pal-item"
                onMouseMove={() => i !== cur && setAt(i)}
                onClick={() => go(it)}
              >
                {it.color ? <i style={{ background: it.color }} aria-hidden /> : it.icon && <it.icon size={16} aria-hidden />}
                <span>{it.label}</span>
                {it.meta && <small>{it.meta}</small>}
              </li>,
            ];
          })}
          {!items.length && <li className="pal-group">결과 없음</li>}
        </ul>
      </div>
    </dialog>
  );
}
