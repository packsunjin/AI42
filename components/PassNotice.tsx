import Link from "next/link";
import { daysLeft, recentPaid } from "@/lib/orders";
import { currentUser } from "@/lib/auth";
import { passOf } from "@/lib/plan";

const kst = (iso: string) => new Date(iso).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });

/** 모둠 화면 위 한 줄: 방금 결제했을 때, 패스가 곧 끝나거나 끝난 지 얼마 안 됐을 때 (선생님에게는 안 보임) */
export default async function PassNotice({ teamId, justPaid, teacher }: { teamId: number; justPaid: boolean; teacher: boolean }) {
  const pass = passOf(teamId);
  if (!pass.expires_at) return null;
  const left = daysLeft(pass.expires_at);
  const go = <Link href={`/teams/${teamId}/pass`}>모둠 패스</Link>;
  if (justPaid && pass.active)
    return (
      <p className="ui-banner" id="pass-notice">
        <span>결제했어요. {kst(pass.expires_at)}까지 모둠 전원이 패스 기능을 써요</span>
        <Link href={`/teams/${teamId}/pass#pass-use-h`}>쓸 수 있는 것</Link>
      </p>
    );
  if (teacher) return null;
  // 친구가 방금 샀으면 나도 알게 (따로 살 필요 없다고)
  const recent = pass.active ? recentPaid(teamId) : undefined;
  const me = recent ? await currentUser() : null;
  if (recent && me && recent.user_id !== me.id)
    return (
      <p className="ui-banner" id="pass-notice">
        <span>{recent.buyer}님이 모둠 패스를 샀어요. {kst(pass.expires_at)}까지 같이 써요</span>
        <Link href={`/teams/${teamId}/pass#pass-use-h`}>쓸 수 있는 것</Link>
      </p>
    );
  if (pass.active && left <= 14)
    return (
      <p className="ui-banner" id="pass-notice">
        <span>모둠 패스가 {left}일 남았어요 ({kst(pass.expires_at)}까지)</span>
        {go}
      </p>
    );
  if (!pass.active && left > -30)
    return (
      <p className="ui-banner" id="pass-notice">
        <span>모둠 패스가 {kst(pass.expires_at)}에 끝났어요</span>
        {go}
      </p>
    );
  return null;
}
