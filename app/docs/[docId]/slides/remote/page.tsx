import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { getDoc } from "@/lib/docs";
import { deckOfDoc } from "@/lib/deckStore";
import Remote from "@/components/Remote";

export const dynamic = "force-dynamic";
export const metadata = { title: "폰 리모컨 | 글자리" };

export default async function RemotePage({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const user = await requireUser(`/docs/${docId}/slides/remote`);
  const doc = getDoc(Number(docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  const deck = deckOfDoc(doc.id);
  if (!deck?.slides.length) redirect(`/docs/${doc.id}/slides`);
  return (
    <main className="narrow">
      <Link href={`/docs/${doc.id}/slides`} className="crumb">
        발표
      </Link>
      <Remote docId={doc.id} teamId={doc.team_id} start={deck} me={user.name} readOnly={role === "teacher"} />
    </main>
  );
}
