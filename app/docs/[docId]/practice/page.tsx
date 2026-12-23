import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listMembers, roleIn } from "@/lib/teams";
import { authorship, docState, getDoc } from "@/lib/docs";
import { toB64 } from "@/lib/b64";
import { NO_DECK } from "@/lib/deckStore";
import { drillCounts, drillsOf } from "@/lib/drills";
import Practice from "@/components/Practice";

export const dynamic = "force-dynamic";

export default async function PracticePage({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const user = await requireUser(`/docs/${docId}/practice`);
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
          <h1>질문 연습</h1>
          <p>{NO_DECK.includes(doc.kind) ? "면접에서 이 글을 보고 물어볼 만한 것이에요." : "선생님이 이 글을 읽고 물어볼 만한 것이에요."} 소리 내어 답해 보세요.</p>
        </div>
      </div>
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
      />
    </main>
  );
}
