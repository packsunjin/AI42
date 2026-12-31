import Link from "next/link";
import { BookOpen, Shapes, CalendarDays, ClipboardCheck, GitBranch, Lightbulb, ListChecks, MessagesSquare, PenLine, Sparkles, type LucideIcon } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { myCheck, myStory } from "@/lib/summary";
import { listBooks } from "@/lib/reading";
import { listActivities } from "@/lib/activity";
import { calendarItems } from "@/lib/calendar";
import { today } from "@/lib/notify";
import "./hub.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "내 기록 | 글자리" };

type Row = { href: string; title: string; meta?: string; icon: LucideIcon };

/** 내 기록: 모둠 밖에서 쓰는 화면을 한 곳에. 왼쪽 줄의 "내 기록" 한 줄이 여기로 온다 */
export default async function RecordHub() {
  const user = await requireUser("/record");
  const now = today();
  const story = myStory(user.id).items.length;
  const { rows } = myCheck(user.id, user.career);
  const holes = rows.reduce((n, r) => n + Number(!r.career) + Number(!r.numbers) + Number(!r.next), 0);
  const books = listBooks(user.id).length;
  const acts = listActivities(user.id).length;
  const next = calendarItems(user.id, now).find((c) => c.day >= now);
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

  const groups: { name: string; rows: Row[] }[] = [
    {
      name: "기록",
      rows: [
        { href: "/story", title: "탐구 흐름", meta: story ? `보고서 ${story}개` : undefined, icon: GitBranch },
        { href: "/me/record", title: "활동 모음", icon: ListChecks },
        { href: "/reading", title: "독서 기록", meta: books ? `책 ${books}권` : undefined, icon: BookOpen },
      ],
    },
    {
      name: "생기부",
      rows: [
        { href: "/check", title: "생기부 점검표", meta: rows.length ? (holes ? `채울 곳 ${holes}곳` : "다 채웠어요") : undefined, icon: ClipboardCheck },
        { href: "/record/fit", title: "세특 맞추기", icon: PenLine },
        { href: "/record/activity", title: "창체 기록", meta: acts ? `활동 ${acts}개` : undefined, icon: Shapes },
        { href: "/interview", title: "면접 준비", icon: MessagesSquare },
        { href: "/story/sky", title: "진로 별자리", meta: user.career || undefined, icon: Sparkles },
      ],
    },
    {
      name: "계획",
      rows: [
        { href: "/topics", title: "주제 찾기", icon: Lightbulb },
        { href: "/calendar", title: "수행평가 달력", meta: next ? `${md(next.day)} ${next.title}` : undefined, icon: CalendarDays },
      ],
    },
  ];

  return (
    <main className="ui-page is-narrow hub">
      <div className="ui-head">
        <h1>내 기록</h1>
      </div>
      {groups.map((g) => (
        <section key={g.name} className="ui-sheet hub-group">
          <div className="ui-sheet-head">
            <h2>{g.name}</h2>
          </div>
          <ul className="ui-list">
            {g.rows.map((r) => (
              <li key={r.href}>
                <Link href={r.href} className="ui-row hub-row">
                  <span className="hub-icon" aria-hidden>
                    <r.icon size={18} />
                  </span>
                  <span className="ui-row-main">
                    <span className="ui-row-title">{r.title}</span>
                    {r.meta && <span className="ui-row-meta">{r.meta}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
