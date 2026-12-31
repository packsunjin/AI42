import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, listMembers, roleIn } from "@/lib/teams";
import { listMeetings, nextMeeting } from "@/lib/meeting";
import { attendNames } from "@/lib/meetingLines";
import { dayLabel } from "@/lib/when";
import MeetingLive from "@/components/MeetingLive";
import { newMeeting } from "./actions";

export const dynamic = "force-dynamic";

/* 회의록 목록: 지난 회의부터 거꾸로. 누가 새로 쓰면 바로 보인다 */
export default async function MeetingsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const teacher = roleIn(team.id, user.id) === "teacher";
  const crew = listMembers(team.id).filter((m) => m.role !== "teacher");
  const rows = listMeetings(team.id);
  const next = nextMeeting(team.id);
  const add = !teacher && (
    <form action={newMeeting.bind(null, team.id)}>
      <button type="submit" className="btn btn-primary btn-sm">
        새 회의록
      </button>
    </form>
  );

  return (
    <>
      <MeetingLive teamId={team.id} me={user.id} />
      {next && (
        <p className="ui-banner">
          <span>
            다음 회의 {dayLabel(next.next_day)}
            {next.next_what.trim() && `, ${next.next_what.trim().split("\n")[0]}`}
          </span>
          <Link href={`/teams/${team.id}/meetings/${next.id}`}>지난 회의록</Link>
        </p>
      )}
      <section className="ui-sheet" id="meetings" aria-labelledby="meetings-h">
        <div className="ui-sheet-head">
          <h2 id="meetings-h">
            회의록{rows.length > 0 && <span className="ui-num">{rows.length}</span>}
          </h2>
          <span className="mtg-people">
            <Link href={`/teams/${team.id}/minutes`} className="btn btn-sm">
              채팅으로 회의록
            </Link>
            {add}
          </span>
        </div>
        {rows.length === 0 ? (
          <div className="ui-empty">
            <p>아직 회의록이 없어요.</p>
          </div>
        ) : (
          <ul className="ui-list mtg-rows">
            {rows.map((r) => {
              const who = attendNames(r.attend, crew);
              const first = r.decided.split("\n").map((x) => x.trim()).find(Boolean);
              return (
                <li key={r.id} className="ui-row">
                  <div className="ui-row-main">
                    <Link href={`/teams/${team.id}/meetings/${r.id}`} className="ui-row-title">
                      {dayLabel(r.day)} 회의
                    </Link>
                    <span className="ui-row-meta">
                      {who.length ? `${who.length}명 참석` : "참석 안 적음"}
                      {first && `, ${first.replace(/^[-*•·]\s*/, "")}`}
                    </span>
                  </div>
                  <div className="ui-row-end">
                    {r.n > 0 && (
                      <span className={r.done === r.n ? "mtg-count is-done" : "mtg-count"}>
                        할 일 {r.done}/{r.n}
                      </span>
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
