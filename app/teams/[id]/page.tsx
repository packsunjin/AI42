import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { getTeamFor, listMembers } from "@/lib/teams";
import { listFiles } from "@/lib/files";
import { recentMessages } from "@/lib/messages";
import Chat from "@/components/Chat";
import FilePanel from "@/components/FilePanel";
import CopyButton from "@/components/CopyButton";
import Time from "@/components/Time";

export const dynamic = "force-dynamic";

const ACTIVITY_LABEL: Record<string, (d: string) => string> = {
  "team.create": (d) => `팀 "${d}"을(를) 만들었어요`,
  "team.join": () => "팀에 참여했어요",
  "file.upload": (d) => `파일 "${d}"을(를) 올렸어요`,
  "file.delete": (d) => `파일 "${d}"을(를) 삭제했어요`,
};

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();

  const members = listMembers(team.id);
  const files = listFiles(team.id);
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

  return (
    <main className="container stack">
      <div>
        <p className="muted small"><Link href="/teams">← 내 팀 목록</Link></p>
        <h1>{team.name}</h1>
        {team.description && <p className="muted" style={{ margin: 0 }}>{team.description}</p>}
      </div>

      <div className="workspace">
        <Chat teamId={team.id} meId={user.id} initial={messages} />

        <aside className="side">
          <FilePanel teamId={team.id} meId={user.id} isOwner={isOwner} files={files} />

          <section className="card stack">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>멤버 {members.length}명</h2>
            </div>
            <div className="row muted small">
              초대 코드 <code className="invite">{team.invite_code}</code>
              <CopyButton text={team.invite_code} />
            </div>
            <ul className="list">
              {members.map((m) => (
                <li key={m.id}>
                  <span className="name">
                    {m.name} {m.role === "owner" && <span className="badge">팀장</span>}
                  </span>
                  <span className="muted small">메시지 {msgCounts.get(m.id) ?? 0}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card stack">
            <h2 style={{ margin: 0 }}>활동 기록</h2>
            {activity.length === 0 ? (
              <p className="muted">아직 기록이 없어요.</p>
            ) : (
              <ul className="list timeline">
                {activity.map((a) => (
                  <li key={a.id}>
                    <strong>{a.user_name}</strong>{" "}
                    {(ACTIVITY_LABEL[a.kind] ?? (() => a.kind))(a.detail)}
                    <div className="muted small"><Time value={a.created_at} /></div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
