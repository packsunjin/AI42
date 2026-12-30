import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { docText, getDoc } from "@/lib/docs";
import { polishOf, stagesOf } from "@/lib/polishRules";
import OutputBar from "@/components/OutputBar";
import PolishList from "@/components/PolishList";
import "./polish.css";

export const dynamic = "force-dynamic";

export default async function PolishPage({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const user = await requireUser(`/docs/${docId}/polish`);
  const doc = getDoc(Number(docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  const text = docText(doc.id);

  return (
    <main data-full className="out-page">
      <OutputBar back={`/docs/${doc.id}`} backLabel={doc.title} title="문장 다듬기" />
      <div className="ui-page is-narrow polish-page">
        <PolishList docId={doc.id} start={{ ...polishOf(text), stages: stagesOf(text) }} readOnly={role === "teacher"} />
      </div>
    </main>
  );
}
