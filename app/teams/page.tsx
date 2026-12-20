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
    <main>
      <h1>내 팀</h1>
      {teams.length === 0 ? (
        <p>참여한 팀이 없어요.</p>
      ) : (
        <ul>
          {teams.map((t) => (
            <li key={t.id}>
              <Link href={`/teams/${t.id}`}>{t.name}</Link> ({t.member_count}명)
              {t.description && ` — ${t.description}`}
            </li>
          ))}
        </ul>
      )}

      <h2>새 팀 만들기</h2>
      <ActionForm
        action={createTeam}
        submit="팀 만들기"
        fields={[
          { name: "name", label: "팀 이름", required: true },
          { name: "description", label: "설명 (선택)", textarea: true },
        ]}
      />

      <h2>초대 코드로 참여</h2>
      <ActionForm
        action={joinTeam}
        submit="참여하기"
        fields={[{ name: "code", label: "초대 코드", required: true }]}
      />
    </main>
  );
}
