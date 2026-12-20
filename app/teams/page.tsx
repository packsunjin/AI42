import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listMembers, listTeams } from "@/lib/teams";
import { hasPass } from "@/lib/plan";
import ActionForm from "@/components/ActionForm";
import Avatar from "@/components/Avatar";
import Time from "@/components/Time";
import { createTeam, joinTeam } from "../actions";

export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const user = await requireUser();
  const teams = listTeams(user.id);

  return (
    <main>
      <div className="page-head">
        <h1>내 모둠</h1>
      </div>

      <div className="workspace">
        <div>
          {teams.length === 0 ? (
            <section className="card">
              <h2>참여한 모둠이 없어요.</h2>
              <p className="muted" style={{ margin: 0 }}>
                팀장이라면 오른쪽에서 모둠을 만들고 초대 코드를 단톡방에 보내세요. 코드를 받았다면 아래 칸에 넣으면 돼요.
              </p>
            </section>
          ) : (
            <ul className="team-grid">
              {teams.map((t) => (
                <li key={t.id}>
                  <Link href={`/teams/${t.id}`} className="card team-card">
                    <div className="row">
                      <h3>{t.name}</h3>
                      <span className="spacer" />
                      {hasPass(t.id) && <span className="badge badge-pass">패스</span>}
                    </div>
                    {t.description && <p>{t.description}</p>}
                    <div className="foot row">
                      <span className="avatars">
                        {listMembers(t.id)
                          .slice(0, 5)
                          .map((m) => (
                            <Avatar key={m.id} name={m.name} />
                          ))}
                      </span>
                      <small>
                        {t.member_count}명, 문서 {t.doc_count}개
                      </small>
                      <span className="spacer" />
                      {t.owner_id === user.id && <small>팀장</small>}
                    </div>
                    {t.last_at && (
                      <small>
                        마지막 활동 <Time value={t.last_at} />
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
            <h2>새 모둠 만들기</h2>
            <ActionForm
              action={createTeam}
              submit="모둠 만들기"
              fields={[
                { name: "name", label: "모둠 이름 (예: 2학년 3반 과학 1모둠)", required: true },
                { name: "description", label: "탐구 주제 (선택)", textarea: true },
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
