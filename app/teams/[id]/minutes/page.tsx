import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getTeamFor, roleIn } from "@/lib/teams";
import { today } from "@/lib/notify";
import MinutesMaker from "@/components/MinutesMaker";
import { makeDraft, storeMinutes } from "./actions";

export const dynamic = "force-dynamic";

/* 채팅으로 회의록: 때를 고르면 채팅에서 모은 글. 저장하면 회의록 목록의 한 장이 된다 */
export default async function MinutesPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  if (roleIn(team.id, user.id) === "teacher") redirect(`/teams/${team.id}/meetings`);
  return (
    <>
      <p className="mtg-back no-print">
        <Link href={`/teams/${team.id}/meetings`}>
          <ChevronLeft size={16} aria-hidden />
          회의록
        </Link>
      </p>
      <MinutesMaker teamId={team.id} today={today()} draft={makeDraft.bind(null, team.id)} save={storeMinutes.bind(null, team.id)} />
    </>
  );
}
