import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isMember } from "@/lib/teams";
import { docState, getDoc } from "@/lib/docs";
import { toB64 } from "@/lib/b64";
import DocEditor from "@/components/DocEditor";

export const dynamic = "force-dynamic";

export default async function DocPage({ params }: { params: Promise<{ docId: string }> }) {
  const user = await requireUser();
  const doc = getDoc(Number((await params).docId));
  if (!doc || !isMember(doc.team_id, user.id)) notFound();

  return (
    <main>
      <p><Link href={`/teams/${doc.team_id}`}>← 팀으로</Link></p>
      <h1>{doc.title}</h1>
      <DocEditor docId={doc.id} teamId={doc.team_id} title={doc.title} initialState={toB64(docState(doc.id))} />
    </main>
  );
}
