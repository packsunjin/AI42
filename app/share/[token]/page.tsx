import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { all, get } from "@/lib/db";
import { docText } from "@/lib/docs";
import { keywordGraph } from "@/lib/keywords";
import { listMembers } from "@/lib/teams";
import ShareGalaxy from "@/components/ShareGalaxy";
import OutputBar from "@/components/OutputBar";

export const dynamic = "force-dynamic";

/** 공유된 키워드 우주. 문장은 보내지 않고 낱말과 연결만 보낸다. */
function load(token: string) {
  if (!/^[\w-]{10,40}$/.test(token)) return null;
  // 모둠원 이름은 밖에 보이지 않게 별에서 뺀다
  const names = (teamId: number) => listMembers(teamId).map((m) => m.name);
  const doc = get<{ id: number; title: string; team_id: number }>("SELECT id, title, team_id FROM docs WHERE share_token = ? AND deleted_at IS NULL", token);
  if (doc) return { title: doc.title, text: docText(doc.id), names: names(doc.team_id) };
  const team = get<{ id: number; name: string }>("SELECT id, name FROM teams WHERE share_token = ?", token);
  if (!team) return null;
  const docs = all<{ id: number }>("SELECT id FROM docs WHERE team_id = ? AND deleted_at IS NULL", team.id);
  return { title: team.name, text: docs.map((d) => docText(d.id)).join("\n\n"), names: names(team.id) };
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const s = load((await params).token);
  return { title: s ? `${s.title} 키워드 우주 | 글자리` : "글자리", robots: { index: false } };
}

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const s = load((await params).token);
  if (!s) notFound();
  const graph = keywordGraph(s.text, 28, "", s.names);
  return (
    <main data-full className="out-page share-page">
      <OutputBar title={`${s.title} 키워드 우주`}>
        <Link href="/signup" className="btn btn-primary btn-sm">
          내 보고서로 만들기
        </Link>
      </OutputBar>
      <div className="ui-page is-wide">
        {graph.nodes.length === 0 ? <p className="ui-sheet ui-empty">별이 없어요.</p> : <ShareGalaxy graph={graph} />}
      </div>
    </main>
  );
}
