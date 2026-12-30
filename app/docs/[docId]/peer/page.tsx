import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDoc } from "@/lib/docs";
import { roleIn } from "@/lib/teams";
import { peerNotes, peerSections } from "@/lib/peerRead";
import OutputBar from "@/components/OutputBar";
import PeerRead from "@/components/PeerRead";

export const dynamic = "force-dynamic";

/** 친구 읽기: 모둠원 보고서를 칸마다 읽고 의견을 남긴다 */
export default async function PeerPage({ params }: { params: Promise<{ docId: string }> }) {
  const user = await requireUser();
  const doc = getDoc(Number((await params).docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  if (role === "teacher") redirect(`/docs/${doc.id}`);
  const sections = peerSections(doc.id);
  return (
    <main data-full className="out-page peer-page">
      <OutputBar back={`/teams/${doc.team_id}`} backLabel="모둠으로" title={`친구 읽기: ${doc.title}`} />
      <PeerRead docId={doc.id} teamId={doc.team_id} me={user.id} sections={sections} notes={peerNotes(doc.id, user.id)} />
    </main>
  );
}
