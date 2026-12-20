import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { docState, getDoc } from "@/lib/docs";
import { toB64 } from "@/lib/b64";
import DocEditor from "@/components/DocEditor";

export const dynamic = "force-dynamic";

export default async function DocPage({ params }: { params: Promise<{ docId: string }> }) {
  const user = await requireUser();
  const doc = getDoc(Number((await params).docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  const teacher = role === "teacher";

  return (
    <main>
      <Link href={`/teams/${doc.team_id}`} className="crumb">
        ← 팀으로
      </Link>
      <div className="page-head">
        <h1>{doc.title}</h1>
      </div>
      {teacher && <p className="banner">👩‍🏫 선생님 보기 (읽기 전용, 학생들이 고치는 내용이 실시간으로 보여요)</p>}
      <DocEditor
        docId={doc.id}
        teamId={doc.team_id}
        title={doc.title}
        initialState={toB64(docState(doc.id))}
        meId={user.id}
        readOnly={teacher}
      />
    </main>
  );
}
