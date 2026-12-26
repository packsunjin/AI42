import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, roleIn } from "@/lib/teams";
import { docState, getDoc } from "@/lib/docs";
import { aiLines, aiLog } from "@/lib/aiLog";
import { toB64 } from "@/lib/b64";
import { coverOf } from "@/lib/cover";
import PaperView from "@/components/PaperView";

export const dynamic = "force-dynamic";

export default async function PaperPage({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const user = await requireUser(`/docs/${docId}/paper`);
  const doc = getDoc(Number(docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();

  return (
    <main>
      <Link href={`/docs/${doc.id}`} className="crumb">
        {doc.title}
      </Link>
      <div className="page-head page-tool">
        <div>
          <h1>완성본</h1>
          <p>내는 모양 그대로예요. 한글, 워드, PDF로 받을 수 있어요.</p>
        </div>
      </div>
      <PaperView
        docId={doc.id}
        teamId={doc.team_id}
        title={doc.title}
        kind={doc.kind}
        state={toB64(docState(doc.id))}
        start={coverOf(doc, getTeamFor(doc.team_id, user.id)!)}
        ai={aiLines(aiLog(doc.id))}
        readOnly={role === "teacher"}
      />
    </main>
  );
}
