import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, roleIn } from "@/lib/teams";
import { docState, getDoc } from "@/lib/docs";
import { toB64 } from "@/lib/b64";
import { hasPass, serverAiEnabled } from "@/lib/plan";
import { kindOf } from "@/lib/templates";
import DocEditor from "@/components/DocEditor";

export const dynamic = "force-dynamic";

export default async function DocPage({ params }: { params: Promise<{ docId: string }> }) {
  const user = await requireUser();
  const doc = getDoc(Number((await params).docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  const teacher = role === "teacher";
  const team = getTeamFor(doc.team_id, user.id)!;

  return (
    <main>
      <Link href={`/teams/${doc.team_id}`} className="crumb">
        {team.name}
      </Link>
      <div className="page-head">
        <div>
          <h1>{doc.title}</h1>
          <p>{kindOf(doc.kind).label}</p>
        </div>
        <Link href={`/docs/${doc.id}/ai-log`} className="btn">
          AI 활용 내역
        </Link>
      </div>
      {teacher && <p className="banner">선생님 보기 화면이에요. 학생들이 고치는 내용이 바로 보이고, 고칠 수는 없어요.</p>}
      <DocEditor
        docId={doc.id}
        teamId={doc.team_id}
        title={doc.title}
        initialState={toB64(docState(doc.id))}
        meId={user.id}
        kind={doc.kind}
        serverAi={serverAiEnabled() && hasPass(doc.team_id)}
        career={user.career}
        readOnly={teacher}
      />
    </main>
  );
}
