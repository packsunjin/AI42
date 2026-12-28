import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor } from "@/lib/teams";
import { authorship, docText, listDocs } from "@/lib/docs";
import { listMembers } from "@/lib/teams";
import { keywords, ownersOf } from "@/lib/keywords";
import TeamSpace from "@/components/TeamSpace";
import { hasPass, serverAiEnabled } from "@/lib/plan";

export const dynamic = "force-dynamic";

export default async function TeamMapPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const docs = listDocs(team.id);
  const sources = docs.map((d) => ({ title: d.title, text: docText(d.id) }));
  const owners = ownersOf(docs.flatMap((d) => authorship(d.id)));
  const hue = (name: string) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);
  const people = Object.fromEntries(listMembers(team.id).map((m) => [m.id, { name: m.name, h: hue(m.name) }]));
  const all = sources.map((s) => s.text).join("\n");
  const top = keywords(all, 5, Object.values(people).map((p) => p.name));

  return (
    <main>
      <Link href={`/teams/${team.id}`} className="crumb">
        {team.name}
      </Link>
      <div className="page-head">
        <div>
          <h1>모둠 키워드 우주</h1>
          <p>
            문서 {sources.length}개를 합쳐서 그렸어요. 큰 별은 모둠이 많이 쓴 말, 선은 같은 문장에 함께 나온 말이에요.
          </p>
        </div>
      </div>
      {top.length < 3 ? (
        <p className="empty card">문서에 문장이 더 쌓이면 모둠의 생각이 별자리로 이어져요.</p>
      ) : (
        <>
          <TeamSpace teamId={team.id} serverAi={serverAiEnabled() && hasPass(team.id)} title={team.name} sources={sources} career={user.career} owners={owners} people={people} />
          <p className="muted" style={{ marginTop: 12 }}>
            가장 많이 쓴 말: {top.map((k) => `${k.word} ${k.n}번`).join(", ")}. 별을 누르면 이어진 별만 밝아져요.
          </p>
        </>
      )}
    </main>
  );
}
