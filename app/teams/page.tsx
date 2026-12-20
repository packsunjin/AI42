import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listTeams } from "@/lib/teams";
import ActionForm from "@/components/ActionForm";
import { createTeam, joinTeam } from "../actions";

export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const user = await requireUser();
  const teams = listTeams(user.id);

  return (
    <main className="container stack">
      <h1>내 프로젝트 팀</h1>
      {teams.length === 0 ? (
        <p className="muted">아직 참여한 팀이 없어요. 새 팀을 만들거나 초대 코드로 들어가세요.</p>
      ) : (
        <ul className="team-list">
          {teams.map((t) => (
            <li key={t.id}>
              <Link href={`/teams/${t.id}`} className="card stack" style={{ gap: 6 }}>
                <strong>{t.name}</strong>
                {t.description && <span className="muted">{t.description}</span>}
                <span className="badge" style={{ alignSelf: "flex-start" }}>멤버 {t.member_count}명</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="grid2" style={{ marginTop: 16 }}>
        <section className="card stack">
          <h2>새 팀 만들기</h2>
          <ActionForm
            action={createTeam}
            submit="팀 만들기"
            fields={[
              { name: "name", label: "팀 이름", required: true, placeholder: "예: 2학년 3반 과학탐구 1조" },
              { name: "description", label: "설명 (선택)", textarea: true, placeholder: "탐구 주제, 목표 등" },
            ]}
          />
        </section>
        <section className="card stack">
          <h2>초대 코드로 참여</h2>
          <ActionForm
            action={joinTeam}
            submit="참여하기"
            fields={[{ name: "code", label: "초대 코드", required: true, placeholder: "8자리 코드" }]}
          />
        </section>
      </div>
    </main>
  );
}
