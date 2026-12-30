import Link from "next/link";
import { daysLeft } from "@/lib/orders";
import { passOf } from "@/lib/plan";

const kst = (iso: string) => new Date(iso).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });

/** 모둠 화면 위 한 줄: 방금 결제했을 때, 패스가 곧 끝나거나 끝난 지 얼마 안 됐을 때 (선생님에게는 안 보임) */
export default function PassNotice({ teamId, justPaid, teacher }: { teamId: number; justPaid: boolean; teacher: boolean }) {
  const pass = passOf(teamId);
  if (!pass.expires_at) return null;
  const left = daysLeft(pass.expires_at);
  const go = <Link href={`/teams/${teamId}/pass`}>모둠 패스</Link>;
  if (justPaid && pass.active)
    return (
      <p className="ui-banner" id="pass-notice">
        <span>결제했어요. 모둠 패스 {kst(pass.expires_at)}까지</span>
        {go}
      </p>
    );
  if (teacher) return null;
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
