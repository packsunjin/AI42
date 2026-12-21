import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { getTeamFor, listMembers, roleIn, teacherCode } from "@/lib/teams";
import { listFiles } from "@/lib/files";
import { recentMessages } from "@/lib/messages";
import { listDocs } from "@/lib/docs";
import { createDoc, linkClass } from "@/app/actions";
import { classOfTeam, liveSession } from "@/lib/classes";
import { IMPORT_ACCEPT } from "@/lib/importDoc";
import ActionForm from "@/components/ActionForm";
import Chat from "@/components/Chat";
import FilePanel from "@/components/FilePanel";
import CopyButton from "@/components/CopyButton";
import Time from "@/components/Time";
import Avatar from "@/components/Avatar";
import { limitsFor, passOf } from "@/lib/plan";
import { KINDS, kindOf } from "@/lib/templates";
import Presence from "@/components/Presence";

export const dynamic = "force-dynamic";

const ACTIVITY_LABEL: Record<string, (d: string) => string> = {
  "team.create": (d) => `모둠 "${d}"을(를) 만들었어요`,
  "team.join": () => "모둠에 참여했어요",
  "file.upload": (d) => `파일 "${d}"을(를) 올렸어요`,
  "file.delete": (d) => `파일 "${d}"을(를) 삭제했어요`,
  "doc.create": (d) => `문서 "${d}"을(를) 만들었어요`,
  comment: (d) => `문서 "${d}"에 댓글을 달았어요`,
  "ai.comment": (d) => `(AI) 문서 "${d}"에 댓글을 달았어요`,
  "ai.suggest": (d) => `(AI) 문서 "${d}"에 수정을 제안했어요`,
  "pass.buy": () => "모둠 패스를 샀어요",
  "pass.ref": (d) => `추천 코드로 ${d}일을 더 받았어요`,
  "class.link": (d) => `수업 "${d}"에 연결했어요`,
};

export default async function TeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();

  const members = listMembers(team.id);
  const klass = classOfTeam(team.id);
  const live = klass ? liveSession(klass.id) : null;
  const files = listFiles(team.id);
  const docs = listDocs(team.id);
  const messages = recentMessages(team.id);
  const activity = all<{ id: number; kind: string; detail: string; created_at: string; user_name: string }>(
    `SELECT a.id, a.kind, a.detail, a.created_at, u.name AS user_name FROM activity a
     JOIN users u ON u.id = a.user_id WHERE a.team_id = ? ORDER BY a.id DESC LIMIT 30`,
    team.id,
  );
  const msgCounts = new Map(
    all<{ user_id: number; n: number }>(
      "SELECT user_id, COUNT(*) AS n FROM messages WHERE team_id = ? GROUP BY user_id",
      team.id,
    ).map((r) => [r.user_id, r.n]),
  );
  const isOwner = team.owner_id === user.id;
  const teacher = roleIn(team.id, user.id) === "teacher";
  const pass = passOf(team.id);
  const tcode = isOwner && pass.active ? teacherCode(team) : null;
  const justPaid = (await searchParams).paid === "1";
  const until = pass.expires_at ? new Date(pass.expires_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" }) : "";

  return (
    <main>
      <Link href="/teams" className="crumb">
        내 모둠
      </Link>
      <div className="page-head">
        <div>
          <h1>{team.name}</h1>
          {team.description && <p>{team.description}</p>}
        </div>
        <div className="row">
          <Presence teamId={team.id} meId={user.id} />
          {pass.active ? (
            <Link href={`/teams/${team.id}/pass`} className="badge badge-pass" style={{ textDecoration: "none" }}>
              모둠 패스 {until}까지
            </Link>
          ) : (
            !teacher && (
              <Link href={`/teams/${team.id}/pass`} className="btn btn-sm">
                모둠 패스
              </Link>
            )
          )}
          <Link href={`/teams/${team.id}/map`} className="btn space-btn">
            키워드 우주
          </Link>
          <Link href={`/teams/${team.id}/contrib`} className="btn">
            기여도 보고서
          </Link>
        </div>
      </div>
      {justPaid && pass.active && (
        <p className="banner">결제가 끝났어요. 이 모둠은 {until}까지 모둠 패스를 써요.</p>
      )}
      {teacher && <p className="banner">선생님 보기 화면이에요. 읽기만 할 수 있어요.</p>}

      <div className="workspace">
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>문서</h2>
              <small>{docs.length}개</small>
            </div>
            {docs.length === 0 ? (
              <p className="empty">
                아직 문서가 없어요. 탐구 보고서나 세특 자료처럼 종류를 고르면 쓸 칸이 미리 들어가요.
              </p>
            ) : (
              <ul className="list">
                {docs.map((d) => (
                  <li key={d.id}>
                    <span className="icon" aria-hidden />
                    <div className="grow">
                      <Link href={`/docs/${d.id}`} className="title">
                        {d.title}
                      </Link>
                      <small>
                        {kindOf(d.kind).label}, {d.creator_name}, 마지막 수정 <Time value={d.updated_at} />
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {!teacher && (
              <div style={{ marginTop: 14 }}>
                <ActionForm
                  action={createDoc.bind(null, team.id)}
                  submit="새 문서"
                  inline
                  fields={[
                    { name: "kind", label: "종류", options: KINDS.map((k) => [k.id, k.label]) },
                    { name: "title", label: "문서 제목", required: true },
                    { name: "file", label: "가져오기 (선택: 구글 문서·한글에서 받은 .docx/.hwpx/.txt)", type: "file", accept: IMPORT_ACCEPT },
                  ]}
                />
              </div>
            )}
          </section>

          <FilePanel
            teamId={team.id}
            meId={user.id}
            isOwner={isOwner}
            files={files}
            readOnly={teacher}
            maxMB={limitsFor(team.id).fileMB}
          />

          <section className="card">
            <h2>활동 기록</h2>
            {activity.length === 0 ? (
              <p className="empty">기록이 없어요.</p>
            ) : (
              <ul className="timeline">
                {activity.map((a) => (
                  <li key={a.id}>
                    <b>{a.user_name}</b> {(ACTIVITY_LABEL[a.kind] ?? (() => a.kind))(a.detail)}{" "}
                    <small>
                      <Time value={a.created_at} />
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="rail">
          <Chat teamId={team.id} meId={user.id} initial={messages} readOnly={teacher} />

          <section className="card">
            <h2>모둠원 {members.length}명</h2>
            <ul className="list">
              {members.map((m) => (
                <li key={m.id}>
                  <Avatar name={m.name} />
                  <span className="grow">
                    {m.name}
                    {m.role === "owner" && " (팀장)"}
                    {m.role === "teacher" && " (선생님)"}
                  </span>
                  {m.role !== "teacher" && <small>채팅 {msgCounts.get(m.id) ?? 0}</small>}
                </li>
              ))}
            </ul>
            {!teacher && (
              <div style={{ marginTop: 14 }}>
                <p className="muted" style={{ marginBottom: 6 }}>
                  친구 초대 코드
                </p>
                <p className="row">
                  <code>{team.invite_code}</code> <CopyButton text={team.invite_code} />
                </p>
              </div>
            )}
            {tcode && (
              <p style={{ marginTop: 6 }}>
                <span className="muted" style={{ display: "block", marginBottom: 6 }}>
                  선생님 초대 코드 (선생님은 읽기만 가능):
                </span>
                <span className="row">
                  <code>{tcode}</code> <CopyButton text={tcode} />
                </span>
              </p>
            )}
            {klass ? (
              <p className="muted" style={{ marginTop: 10 }}>
                수업 <b>{klass.name}</b>에 연결됨.{" "}
                {live ? "지금 수업 중이에요. 이때 쓴 글자는 수업 중 작성으로 세요." : "수업 시간이 아니에요."}
              </p>
            ) : (
              isOwner && (
                <div style={{ marginTop: 14 }}>
                  <ActionForm
                    action={linkClass.bind(null, team.id)}
                    submit="수업에 연결"
                    inline
                    fields={[{ name: "code", label: "선생님께 받은 수업 코드", required: true }]}
                  />
                </div>
              )
            )}
            {isOwner && !pass.active && !klass && (
              <p className="muted" style={{ marginTop: 6 }}>
                선생님께 진행 상황을 보여 주려면 <Link href={`/teams/${team.id}/pass`}>모둠 패스</Link>가 필요해요.
              </p>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
