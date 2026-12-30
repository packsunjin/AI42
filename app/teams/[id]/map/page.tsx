import "next/link"; // 속도: 이 화면 묶음에 Link를 넣는다 (없으면 Next.js가 위쪽 화면의 JS를 같이 실어 보낸다)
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
    <section className="ui-sheet team-map" aria-labelledby="map-h">
      <div className="ui-sheet-head">
        <h2 id="map-h">키워드 우주</h2>
      </div>
      {top.length < 3 ? (
        <p className="ui-empty">아직 키워드가 없어요.</p>
      ) : (
        <>
          <TeamSpace teamId={team.id} serverAi={serverAiEnabled() && hasPass(team.id)} title={team.name} sources={sources} career={user.career} owners={owners} people={people} />
          <p className="ui-meta map-top">많이 쓴 말: {top.map((k) => `${k.word} ${k.n}`).join(", ")}</p>
        </>
      )}
    </section>
  );
}
