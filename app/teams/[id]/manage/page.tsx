import "next/link"; // 속도: 이 화면 묶음에 Link를 넣는다 (없으면 Next.js가 위쪽 화면의 JS를 같이 실어 보낸다)
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { students } from "@/lib/leave";
import { getTeamFor, listMembers, realRoleIn, roleIn, teacherCode } from "@/lib/teams";
import { classOfTeam, liveSession } from "@/lib/classes";
import { passOf } from "@/lib/plan";
import { archiveTeam, linkClass } from "@/app/actions";
import PokeButton from "@/components/PokeButton";
import ActionForm from "@/components/ActionForm";
import Avatar from "@/components/Avatar";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import CopyButton from "@/components/CopyButton";
import InviteLink from "@/components/InviteLink";
import { DemoNote } from "@/components/Demo";
import { handOver, kick, leave, renameTeam, renewInvite } from "@/app/people";

export const dynamic = "force-dynamic";

const ROLE: Record<string, string> = { owner: "모둠장", member: "모둠원", teacher: "선생님" };

export default async function ManagePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const role = roleIn(team.id, user.id);
  const owner = role === "owner";
  const realOwner = realRoleIn(team.id, user.id) === "owner"; // 학년을 끝낸 모둠도 팀장은 되살린다
  const members = listMembers(team.id);
  const klass = classOfTeam(team.id);
  const live = klass ? liveSession(klass.id) : null;
  const tcode = owner && passOf(team.id).active ? teacherCode(team) : null;
  const next = students(team.id).find((m) => m.id !== user.id);
  const after =
    members.length === 1 ? "나 혼자라서 나가면 이 모둠의 보고서와 파일이 모두 지워져요."
    : owner && next ? `쓴 글과 기록은 모둠에 남고, ${next.name}님이 모둠장이 돼요.`
    : "쓴 글과 기록은 모둠에 남아요. 다시 초대받으면 이어서 할 수 있어요.";

  return (
    <div className="team-manage">
      <section className="ui-sheet" id="members">
        <div className="ui-sheet-head">
          <h2>
            모둠원<span className="ui-num">{members.length}</span>
          </h2>
        </div>
        <ul className="ui-list">
          {members.map((m) => (
            <li key={m.id} className="ui-row">
              <Avatar name={m.name} />
              <span className="ui-row-main">
                <span className="ui-row-title">{m.name}</span>
                <span className="ui-row-meta">{ROLE[m.role]}</span>
              </span>
              <span className="ui-row-end">
                {role !== "teacher" && m.role !== "teacher" && m.id !== user.id && <PokeButton teamId={team.id} to={m.id} name={m.name} />}
                {owner && m.role === "member" && (
                  <form action={handOver.bind(null, team.id, m.id)}>
                    <ConfirmSubmit label="모둠장 넘기기" className="btn-sm btn-quiet" question={`${m.name}님에게 모둠장을 넘길까요? 나는 모둠원이 돼요.`} />
                  </form>
                )}
                {owner && m.id !== user.id && (
                  <form action={kick.bind(null, team.id, m.id)}>
                    <ConfirmSubmit label="내보내기" className="btn-sm btn-quiet" question={`${m.name}님을 내보낼까요? 쓴 글은 남고, 초대 링크와 코드가 새로 바뀌어요.`} />
                  </form>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {role !== "teacher" && (
        <section className="ui-sheet" id="invite">
          <div className="ui-sheet-head">
            <h2>초대</h2>
          </div>
          <ul className="ui-list">
            <li className="ui-row">
              <span className="ui-row-main">
                <span className="ui-row-title">
                  <code>{team.invite_code}</code>
                </span>
                <span className="ui-row-meta">친구 초대 코드</span>
              </span>
              <span className="ui-row-end">
                <CopyButton text={team.invite_code} />
                <InviteLink code={team.invite_code} team={team.name} />
              </span>
            </li>
            {tcode && (
              <li className="ui-row">
                <span className="ui-row-main">
                  <span className="ui-row-title">
                    <code>{tcode}</code>
                  </span>
                  <span className="ui-row-meta">선생님 초대 코드 (읽기와 댓글)</span>
                </span>
                <span className="ui-row-end">
                  <CopyButton text={tcode} />
                  <InviteLink code={tcode} team={team.name} teacher />
                </span>
              </li>
            )}
          </ul>
          {owner && (
            <form action={renewInvite.bind(null, team.id)}>
              <ConfirmSubmit label="링크와 코드 새로 만들기" className="btn-sm btn-quiet" question="예전 링크와 코드로는 더 들어올 수 없어요. 선생님 초대 코드도 같이 바뀌어요. 새로 만들까요?" />
            </form>
          )}
        </section>
      )}

      {(klass || owner) && (
        <section className="ui-sheet" id="class">
          <div className="ui-sheet-head">
            <h2>수업</h2>
            {klass && <span className={live ? "ui-pill is-ok" : "ui-pill"}>{live ? "수업 중" : "수업 시간 아님"}</span>}
          </div>
          {klass ? (
            <>
              <p className="ui-meta">{klass.name}</p>
              <p role="status">수업에 연결했어요. 선생님이 모둠을 볼 수 있어요.</p>
            </>
          ) : (
            <ActionForm action={linkClass.bind(null, team.id)} submit="수업에 연결" inline fields={[{ name: "code", label: "수업 코드", required: true, placeholder: "선생님께 받은 코드" }]} />
          )}
        </section>
      )}

      {owner && (
        <section className="ui-sheet">
          <div className="ui-sheet-head">
            <h2>모둠 이름</h2>
          </div>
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

      {realOwner && (
        <section className="ui-sheet" id="year">
          <div className="ui-sheet-head">
            <h2>학년 끝내기</h2>
            {team.archived_at && <span className="ui-pill">끝냄</span>}
          </div>
          {team.archived_at ? (
            <form action={archiveTeam.bind(null, team.id, false)}>
              <button type="submit" className="btn">되살리기</button>
            </form>
          ) : (
            <form action={archiveTeam.bind(null, team.id, true)}>
              <ConfirmSubmit label="학년 끝내기" className="btn-quiet" question={`"${team.name}"의 학년을 끝낼까요? 글은 읽기만 되고 왼쪽 줄에서 빠져요. 내 기록과 검색에는 남고, 언제든 되살릴 수 있어요.`} />
            </form>
          )}
        </section>
      )}

      <section className="ui-sheet" id="leave">
        <div className="ui-sheet-head">
          <h2>나가기</h2>
        </div>
        {user.demo ? (
          <DemoNote />
        ) : (
          <>
            <p className="ui-meta">{after}</p>
            <form action={leave.bind(null, team.id)}>
              <ConfirmSubmit label="나가기" className="btn-quiet" question={`"${team.name}"에서 나갈까요? ${after}`} />
            </form>
          </>
        )}
      </section>
    </div>
  );
}
