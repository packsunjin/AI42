import { headers } from "next/headers";
import { deckOfDoc, publicDeck } from "@/lib/deckStore";
import { hasPass } from "@/lib/plan";
import { codeContext } from "@/lib/showCode";
import Room, { CodeForm } from "@/components/Room";

export const dynamic = "force-dynamic";
export const metadata = { title: "발표 | 글자리", robots: { index: false } };

export default async function RoomShowPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const ctx = codeContext(await headers(), code);
  const deck = "error" in ctx ? null : deckOfDoc(ctx.doc.id);
  if ("error" in ctx || !deck)
    return (
      <main className="narrow room-page">
        <h1>교실 화면에 띄우기</h1>
        <CodeForm error="맞는 발표가 없어요. 휴대폰에 뜬 숫자 여섯 자리를 다시 봐 주세요." />
      </main>
    );
  return (
    <main className="room-page">
      <Room code={code} start={publicDeck(deck)} made={!hasPass(ctx.doc.team_id)} />
    </main>
  );
}
