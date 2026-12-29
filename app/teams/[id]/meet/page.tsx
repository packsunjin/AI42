import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, roleIn } from "@/lib/teams";
import { meetView } from "@/lib/meet";
import { hourLabel, whenLabel } from "@/lib/when";
import { cancelMeet, setMeet } from "@/app/actions";
import MeetGrid from "@/components/MeetGrid";
import ActionForm from "@/components/ActionForm";
import ConfirmSubmit from "@/components/ConfirmSubmit";

export const dynamic = "force-dynamic";

const hours = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => [String(from + i), from + i === 24 ? "밤 12시" : hourLabel(from + i)] as [string, string]);

export default async function MeetPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const teacher = roleIn(team.id, user.id) === "teacher";
  const view = meetView(team.id);

  return (
    <>
      {view.meets.length > 0 && (
        <section className="ui-sheet" id="set">
          <div className="ui-sheet-head">
            <h2>정한 모임</h2>
            <Link href="/notifications#cal">폰 달력에 넣기</Link>
          </div>
          <ul className="ui-list">
            {view.meets.map((m) => (
              <li key={m.id} className="ui-row">
                <span className="ui-row-main">
                  <span className="ui-row-title">
                    {whenLabel(m.day, m.from, m.to)}
                    {m.place && `, ${m.place}`}
                  </span>
                  <span className="ui-row-meta">{m.who}</span>
                </span>
                {!teacher && (
                  <form action={cancelMeet.bind(null, team.id, m.id)}>
                    <ConfirmSubmit label="취소" question={`${whenLabel(m.day, m.from, m.to)} 모임을 취소할까요? 모둠원에게 알려요.`} className="btn btn-sm btn-quiet" />
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <MeetGrid teamId={team.id} me={user.id} canEdit={!teacher} initial={view} setMeet={setMeet.bind(null, team.id)} />

      {!teacher && (
        <details className="ui-sheet meet-own" id="own">
          <summary>직접 정하기</summary>
          <ActionForm
            action={setMeet.bind(null, team.id)}
            submit="이때 모이기"
            fields={[
              { name: "day", label: "날", type: "date", required: true, value: view.days[0] },
              { name: "from", label: "시작", options: hours(6, 23), value: "16" },
              { name: "to", label: "끝", options: hours(7, 24), value: "18" },
              { name: "place", label: "장소 (선택)" },
            ]}
          />
        </details>
      )}
    </>
  );
}
