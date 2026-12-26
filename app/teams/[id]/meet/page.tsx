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
    <main>
      <Link href={`/teams/${team.id}`} className="crumb">
        {team.name}
      </Link>
      <div className="page-head">
        <div>
          <h1>모일 시간</h1>
          <p>모둠원마다 되는 때를 누르면 다 같이 되는 때를 찾아 줘요. 정하면 채팅과 알림으로 알리고 폰 달력에도 들어가요.</p>
        </div>
      </div>

      {view.meets.length > 0 && (
        <section className="card" id="set">
          <h2>정한 모임</h2>
          <ul className="list">
            {view.meets.map((m) => (
              <li key={m.id}>
                <span className="grow">
                  {whenLabel(m.day, m.from, m.to)}
                  {m.place && `, ${m.place}`} <small className="muted">{m.who}님이 정함</small>
                </span>
                {!teacher && (
                  <form action={cancelMeet.bind(null, team.id, m.id)}>
                    <ConfirmSubmit label="취소" question={`${whenLabel(m.day, m.from, m.to)} 모임을 취소할까요? 모둠원에게 알려요.`} className="btn btn-sm" />
                  </form>
                )}
              </li>
            ))}
          </ul>
          <p className="muted">
            폰 달력에 넣으려면 <Link href="/notifications#cal">알림 화면의 폰 달력에 넣기</Link>를 한 번 해 두세요.
          </p>
        </section>
      )}

      <section className="card meet-card" id="free">
        <MeetGrid teamId={team.id} me={user.id} canEdit={!teacher} initial={view} setMeet={setMeet.bind(null, team.id)} />
      </section>

      {!teacher && (
        <section className="card" id="own">
          <h2>직접 정하기</h2>
          <p className="muted">표에 없는 날이나 시간에 모이려면 여기서 정하세요.</p>
          <ActionForm
            action={setMeet.bind(null, team.id)}
            submit="이때 모이기"
            fields={[
              { name: "day", label: "날", type: "date", required: true, value: view.days[0] },
              { name: "from", label: "시작", options: hours(6, 23), value: "16" },
              { name: "to", label: "끝", options: hours(7, 24), value: "18" },
              { name: "place", label: "장소 (안 적어도 돼요)" },
            ]}
          />
        </section>
      )}
    </main>
  );
}
