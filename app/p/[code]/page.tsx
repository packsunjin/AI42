import { headers } from "next/headers";
import { deckOfDoc, publicDeck } from "@/lib/deckStore";
import { hasPass } from "@/lib/plan";
import { codeContext } from "@/lib/showCode";
import OutputBar from "@/components/OutputBar";
import Room, { CodeForm } from "@/components/Room";

export const dynamic = "force-dynamic";
export const metadata = { title: "발표 | 글자리", robots: { index: false } };

export default async function RoomShowPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const ctx = codeContext(await headers(), code);
  const deck = "error" in ctx ? null : deckOfDoc(ctx.doc.id);
  if ("error" in ctx || !deck)
    return (
      <main data-full className="out-page">
        <OutputBar title="교실 화면에 띄우기" />
        <div className="ui-page is-narrow room-page">
          <CodeForm error="맞는 발표가 없어요. 숫자를 다시 봐 주세요." />
        </div>
      </main>
    );
  return (
    <main data-full className="out-page">
      <OutputBar back="/p" backLabel="다른 숫자 넣기" title="발표" />
      <div className="ui-page is-wide">
        <Room code={code} start={publicDeck(deck)} made={!hasPass(ctx.doc.team_id)} />
      </div>
    </main>
  );
}
