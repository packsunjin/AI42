import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { students } from "@/lib/leave";
import { getTeamFor, listMembers, roleIn } from "@/lib/teams";
import ActionForm from "@/components/ActionForm";
import Avatar from "@/components/Avatar";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import CopyButton from "@/components/CopyButton";
import InviteLink from "@/components/InviteLink";
import { handOver, kick, leave, renameTeam, renewInvite } from "@/app/people";

export const dynamic = "force-dynamic";

const ROLE: Record<string, string> = { owner: "팀장", member: "모둠원", teacher: "선생님" };

export default async function ManagePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const role = roleIn(team.id, user.id);
  const owner = role === "owner";
  const members = listMembers(team.id);
  const next = students(team.id).find((m) => m.id !== user.id);
  const after =
    members.length === 1 ? "나 혼자라서 나가면 이 모둠의 문서와 파일이 모두 지워져요."
    : owner && next ? `쓴 글과 기록은 모둠에 남고, ${next.name}님이 팀장이 돼요.`
    : "쓴 글과 기록은 모둠에 남아요. 다시 초대받으면 이어서 할 수 있어요.";

  return (
    <main className="narrow">
      <Link href={`/teams/${team.id}`} className="crumb">
        {team.name}
      </Link>
      <div className="page-head">
        <h1>모둠 관리</h1>
      </div>
      <div className="stack">
        {owner && (
          <section className="card">
            <h2>모둠 이름</h2>
            <ActionForm
              action={renameTeam.bind(null, team.id)}
              submit="저장"
              fields={[
                { name: "name", label: "이름", required: true, value: team.name },
                { name: "description", label: "탐구 주제 (선택)", textarea: true, value: team.description },
              ]}
            />
          </section>
        )}

        {role !== "teacher" && (
          <section className="card">
            <h2>초대하기</h2>
            <p className="muted">링크를 누르고 가입하면 바로 이 모둠에 들어와요. 코드로 들어와도 돼요.</p>
            <p className="row">
              <InviteLink code={team.invite_code} team={team.name} />
              <code>{team.invite_code}</code> <CopyButton text={team.invite_code} />
            </p>
            {owner && (
              <form action={renewInvite.bind(null, team.id)}>
                <ConfirmSubmit label="링크와 코드 새로 만들기" className="btn-sm btn-quiet" question="예전 링크와 코드로는 더 들어올 수 없어요. 선생님 초대 코드도 같이 바뀌어요. 새로 만들까요?" />
              </form>
            )}
          </section>
        )}

        <section className="card">
          <h2>모둠원 {members.length}명</h2>
          <ul className="list">
            {members.map((m) => (
              <li key={m.id}>
                <Avatar name={m.name} />
                <span className="grow">
                  {m.name} <small>{ROLE[m.role]}</small>
                </span>
                {owner && m.role === "member" && (
                  <form action={handOver.bind(null, team.id, m.id)}>
                    <ConfirmSubmit label="팀장 넘기기" className="btn-sm btn-quiet" question={`${m.name}님에게 팀장을 넘길까요? 나는 모둠원이 돼요.`} />
                  </form>
                )}
                {owner && m.id !== user.id && (
                  <form action={kick.bind(null, team.id, m.id)}>
                    <ConfirmSubmit label="내보내기" className="btn-sm btn-quiet" question={`${m.name}님을 내보낼까요? 쓴 글은 남고, 초대 링크와 코드가 새로 바뀌어요.`} />
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>모둠에서 나가기</h2>
          <p className="muted">{after}</p>
          <form action={leave.bind(null, team.id)}>
            <ConfirmSubmit label="나가기" className="btn-quiet" question={`"${team.name}"에서 나갈까요? ${after}`} />
          </form>
        </section>
      </div>
    </main>
  );
}
