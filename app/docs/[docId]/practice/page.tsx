import "next/link"; // 속도: 이 화면 묶음에 Link를 넣는다 (없으면 Next.js가 위쪽 화면의 JS를 같이 실어 보낸다)
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listMembers, roleIn } from "@/lib/teams";
import { authorship, docState, getDoc } from "@/lib/docs";
import { toB64 } from "@/lib/b64";
import { drillCounts, drillsOf } from "@/lib/drills";
import Practice from "@/components/Practice";
import { teamSchools } from "@/lib/school";

export const dynamic = "force-dynamic";

export default async function PracticePage({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const user = await requireUser(`/docs/${docId}/practice`);
  const doc = getDoc(Number(docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();

  return (
    <main data-full className="out-page">
      <Practice
        docId={doc.id}
        teamId={doc.team_id}
        title={doc.title}
        kind={doc.kind}
        state={toB64(docState(doc.id))}
        me={user.id}
        people={Object.fromEntries(listMembers(doc.team_id).filter((m) => m.role !== "teacher").map((m) => [m.id, m.name]))}
        runs={authorship(doc.id)}
        start={drillsOf(doc.id, user.id)}
        counts={drillCounts(doc.id)}
        readOnly={role === "teacher"}
        schools={teamSchools(doc.team_id)}
      />
    </main>
  );
}
