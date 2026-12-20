import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listMembers, listTeams } from "@/lib/teams";
import Time from "@/components/Time";
import ActionForm from "@/components/ActionForm";
import Avatar from "@/components/Avatar";
import { createTeam, joinTeam } from "../actions";

export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const user = await requireUser();
  const teams = listTeams(user.id);

  return (
    <main>
      <div className="page-head">
        <div>
          <h1>내 팀</h1>
          <p>{user.name}님, 오늘도 팀플 화이팅!</p>
        </div>
      </div>

      <div className="workspace">
        <div>
          {teams.length === 0 ? (
            <div className="card empty">
              <p style={{ fontSize: 40, margin: 0 }}>👋</p>
              <h2>참여한 팀이 없어요.</h2>
              <p>오른쪽에서 새 팀을 만들거나, 친구에게 받은 초대 코드로 들어가세요.</p>
            </div>
          ) : (
            <ul className="team-grid">
              {teams.map((t) => (
                <li key={t.id}>
                  <Link href={`/teams/${t.id}`} className="card team-card">
                    <Avatar name={t.name} large />
                    <div>
                      <h3>{t.name}</h3>
                      {t.description && <p>{t.description}</p>}
                    </div>
                    <div className="foot row">
                      <span className="avatars">
                        {listMembers(t.id)
                          .slice(0, 4)
                          .map((m) => (
                            <Avatar key={m.id} name={m.name} />
                          ))}
                      </span>
                      <small>
                        {t.member_count}명 · 문서 {t.doc_count}개
                      </small>
                      <span className="spacer" />
                      {t.owner_id === user.id && <span className="badge badge-brand">팀장</span>}
                    </div>
                    {t.last_at && (
                      <small>
                        최근 활동 <Time value={t.last_at} />
                      </small>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="rail">
          <section className="card">
            <h2>새 팀 만들기</h2>
            <ActionForm
              action={createTeam}
              submit="팀 만들기"
              fields={[
                { name: "name", label: "팀 이름", required: true },
                { name: "description", label: "설명 (선택)", textarea: true },
              ]}
            />
          </section>
          <section className="card">
            <h2>초대 코드로 들어가기</h2>
            <ActionForm
              action={joinTeam}
              submit="참여하기"
              fields={[{ name: "code", label: "초대 코드", required: true }]}
            />
          </section>
        </aside>
      </div>
    </main>
  );
}
