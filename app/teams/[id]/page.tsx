import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { getTeamFor, listMembers, roleIn, teacherCode } from "@/lib/teams";
import { listFiles } from "@/lib/files";
import { recentMessages } from "@/lib/messages";
import { listDocs } from "@/lib/docs";
import { createDoc } from "@/app/actions";
import ActionForm from "@/components/ActionForm";
import Chat from "@/components/Chat";
import FilePanel from "@/components/FilePanel";
import CopyButton from "@/components/CopyButton";
import Time from "@/components/Time";
import Avatar from "@/components/Avatar";
import Presence from "@/components/Presence";

export const dynamic = "force-dynamic";

const ACTIVITY_LABEL: Record<string, (d: string) => string> = {
  "team.create": (d) => `팀 "${d}"을(를) 만들었어요`,
  "team.join": () => "팀에 참여했어요",
  "file.upload": (d) => `파일 "${d}"을(를) 올렸어요`,
  "file.delete": (d) => `파일 "${d}"을(를) 삭제했어요`,
  "doc.create": (d) => `문서 "${d}"을(를) 만들었어요`,
  comment: (d) => `문서 "${d}"에 댓글을 달았어요`,
  "ai.comment": (d) => `(AI) 문서 "${d}"에 댓글을 달았어요`,
  "ai.suggest": (d) => `(AI) 문서 "${d}"에 수정을 제안했어요`,
};

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();

  const members = listMembers(team.id);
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
  const tcode = isOwner ? teacherCode(team) : null;

  return (
    <main>
      <Link href="/teams" className="crumb">
        ← 내 팀 목록
      </Link>
      <div className="page-head">
        <div className="row" style={{ gap: 14 }}>
          <Avatar name={team.name} large />
          <div>
            <h1>{team.name}</h1>
            {team.description && <p>{team.description}</p>}
          </div>
        </div>
        <div className="row">
          <Presence teamId={team.id} meId={user.id} />
          <Link href={`/teams/${team.id}/contrib`} className="btn">
            📊 기여도 보고서 (인쇄·CSV)
          </Link>
        </div>
      </div>
      {teacher && <p className="banner">👩‍🏫 선생님 보기 (읽기 전용)</p>}

      <div className="workspace">
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>문서</h2>
              <span className="badge">{docs.length}개</span>
            </div>
            {docs.length === 0 ? (
              <p className="empty">문서가 없어요. 첫 문서를 만들어 보세요.</p>
            ) : (
              <ul className="list">
                {docs.map((d) => (
                  <li key={d.id}>
                    <span className="icon">📝</span>
                    <div className="grow">
                      <Link href={`/docs/${d.id}`} className="title">
                        {d.title}
                      </Link>
                      <small>
                        {d.creator_name} · 마지막 수정 <Time value={d.updated_at} />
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
                  fields={[{ name: "title", label: "문서 제목", required: true }]}
                />
              </div>
            )}
          </section>

          <FilePanel teamId={team.id} meId={user.id} isOwner={isOwner} files={files} readOnly={teacher} />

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
            <h2>멤버 {members.length}명</h2>
            <ul className="list">
              {members.map((m) => (
                <li key={m.id}>
                  <Avatar name={m.name} />
                  <span className="grow">
                    {m.name}
                    {m.role === "owner" && " (팀장)"}
                    {m.role === "teacher" && " (선생님)"}
                  </span>
                  {m.role !== "teacher" && <small>메시지 {msgCounts.get(m.id) ?? 0}개</small>}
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
          </section>
        </aside>
      </div>
    </main>
  );
}
