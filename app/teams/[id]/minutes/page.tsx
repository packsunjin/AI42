import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getTeamFor, roleIn } from "@/lib/teams";
import { getMinutes, listMinutes, recordOf } from "@/lib/minutes";
import { today } from "@/lib/notify";
import { dayLabel } from "@/lib/when";
import MinutesMaker from "@/components/MinutesMaker";
import CopyButton from "@/components/CopyButton";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import { dropMinutes, makeDraft, storeMinutes } from "./actions";

export const dynamic = "force-dynamic";

/* 채팅으로 회의록: 위에 만들기(또는 고치기), 아래에 저장한 것 날짜순 */
export default async function MinutesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const teacher = roleIn(team.id, user.id) === "teacher";
  const open = Number((await searchParams).m) || 0;
  const editing = open ? getMinutes(team.id, open) : undefined;
  const rows = listMinutes(team.id);
  const base = `/teams/${team.id}/minutes`;

  return (
    <>
      <p className="mtg-back no-print">
        <Link href={`/teams/${team.id}/meetings`}>
          <ChevronLeft size={16} aria-hidden />
          회의록
        </Link>
      </p>
      {!teacher && (
        <MinutesMaker
          key={editing?.id ?? "new"}
          teamId={team.id}
          today={today()}
          initial={editing ? { id: editing.id, day: editing.day, body: editing.body } : null}
          draft={makeDraft.bind(null, team.id)}
          save={storeMinutes.bind(null, team.id)}
        />
      )}
      <section className="ui-sheet" id="minutes-list" aria-labelledby="minutes-list-h">
        <div className="ui-sheet-head">
          <h2 id="minutes-list-h">
            저장한 회의록{rows.length > 0 && <span className="ui-num">{rows.length}</span>}
          </h2>
        </div>
        {rows.length === 0 ? (
          <div className="ui-empty">
            <p>아직 저장한 회의록이 없어요.</p>
          </div>
        ) : (
          <ul className="ui-list">
            {rows.map((r) => {
              const first = r.body.split("\n").find((l) => l.startsWith("- ") && l.length > 2);
              return (
                <li key={r.id} className="ui-row" data-minutes={r.id}>
                  <div className="ui-row-main">
                    {teacher ? (
                      <span className="ui-row-title">{dayLabel(r.day)}</span>
                    ) : (
                      <Link href={`${base}?m=${r.id}`} className="ui-row-title">
                        {dayLabel(r.day)}
                      </Link>
                    )}
                    <span className="ui-row-meta">
                      {first ? first.slice(2) : "정한 것 없음"}
                      {r.editor && `, ${r.editor} 저장`}
                    </span>
                  </div>
                  <div className="ui-row-end">
                    <CopyButton text={r.body} label="복사" />
                    {!teacher && <CopyButton text={recordOf(r.body, user.name)} label="활동 기록 복사" />}
                    {!teacher && (
                      <form action={dropMinutes.bind(null, team.id, r.id)}>
                        <ConfirmSubmit label="지우기" question={`${dayLabel(r.day)} 회의록을 지울까요?`} className="btn btn-sm btn-quiet" />
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
