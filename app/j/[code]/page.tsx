import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { joinTeam } from "@/app/actions";
import ActionForm from "@/components/ActionForm";
import AuthShell from "@/components/AuthShell";
import SignupForm from "@/components/SignupForm";
import { currentUser } from "@/lib/auth";
import { listMembers, roleIn, teamByCode } from "@/lib/teams";

type Props = { params: Promise<{ code: string }> };

/** 단톡방에 붙였을 때 보이는 제목 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const team = teamByCode((await params).code);
  return { title: team ? `${team.name} 초대` : "글자리", description: "글자리 모둠 초대", robots: { index: false } };
}

/** 초대 링크. 가입하거나 로그인하면 코드를 치지 않고 바로 들어간다 */
export default async function InvitePage({ params }: Props) {
  const { code } = await params;
  const team = teamByCode(code);
  const user = await currentUser();
  if (!team)
    return (
      <AuthShell>
        <h1>초대 링크를 찾을 수 없어요</h1>
        <p className="muted">링크를 다시 받아 주세요.</p>
      </AuthShell>
    );
  if (user && roleIn(team.id, user.id)) redirect(`/teams/${team.id}`);
  // 이름은 들어온 뒤에만 보여 준다. 초대 링크가 단톡방 밖으로 퍼져도 학생 이름이 새지 않게 (모둠 이름과 몇 명인지만)
  const n = listMembers(team.id).filter((m) => m.role !== "teacher").length;
  return (
    <AuthShell>
      <h1>{team.name}</h1>
      <p className="ui-meta">{team.role === "teacher" ? "선생님 초대" : `모둠 초대, 모둠원 ${n}명`}</p>
      {user ? (
        <>
          <p className="ui-meta">{user.name}</p>
          <ActionForm action={joinTeam.bind(null, code)} submit="들어가기" fields={[]} />
        </>
      ) : (
        <SignupForm next={`/j/${code}`} submit="가입하고 들어가기" />
      )}
    </AuthShell>
  );
}
