import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDoc } from "@/lib/docs";
import { roleIn } from "@/lib/teams";
import { roleView } from "@/lib/roleSplit";
import OutputBar from "@/components/OutputBar";
import RoleSplit from "@/components/RoleSplit";

export const dynamic = "force-dynamic";

/** 모둠 역할 나누기: 칸을 고르게 나눠 제안하고, 받은 사람이 맡는다 */
export default async function RolesPage({ params }: { params: Promise<{ docId: string }> }) {
  const user = await requireUser();
  const doc = getDoc(Number((await params).docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  if (role === "teacher") redirect(`/docs/${doc.id}`);
  return (
    <main data-full className="out-page">
      <OutputBar back={`/docs/${doc.id}`} backLabel={doc.title} title={`역할 나누기: ${doc.title}`} />
      <div className="ui-page">
        <RoleSplit docId={doc.id} meId={user.id} initial={roleView(doc)} />
      </div>
    </main>
  );
}
