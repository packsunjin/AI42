import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, roleIn } from "@/lib/teams";
import { docState, getDoc } from "@/lib/docs";
import { aiLines, aiLog } from "@/lib/aiLog";
import { toB64 } from "@/lib/b64";
import { coverOf } from "@/lib/cover";
import { deckOfDoc, NO_DECK, speakers } from "@/lib/deckStore";
import { hasPass } from "@/lib/plan";
import DeckView from "@/components/DeckView";

export const dynamic = "force-dynamic";

export default async function SlidesPage({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const user = await requireUser(`/docs/${docId}/slides`);
  const doc = getDoc(Number(docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  if (NO_DECK.includes(doc.kind)) redirect(`/docs/${doc.id}`);

  return (
    <main>
      <Link href={`/docs/${doc.id}`} className="crumb">
        {doc.title}
      </Link>
      <div className="page-head page-tool">
        <div>
          <h1>발표</h1>
          <p>문서를 고치면 손대지 않은 장은 저절로 따라 바뀌어요.</p>
        </div>
      </div>
      <DeckView
        docId={doc.id}
        teamId={doc.team_id}
        title={doc.title}
        kind={doc.kind}
        state={toB64(docState(doc.id))}
        start={deckOfDoc(doc.id)}
        cover={coverOf(doc, getTeamFor(doc.team_id, user.id)!)}
        ai={aiLines(aiLog(doc.id))}
        names={speakers(doc.team_id)}
        readOnly={role === "teacher"}
        made={!hasPass(doc.team_id)}
      />
    </main>
  );
}
