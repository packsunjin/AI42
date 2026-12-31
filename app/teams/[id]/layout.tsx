import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, MoreHorizontal } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getTeamFor, listMembers, roleIn } from "@/lib/teams";
import { recentMessages } from "@/lib/messages";
import { listDocs } from "@/lib/docs";
import { daysTo } from "@/lib/tasks";
import TeamColors from "@/components/TeamColors";
import Avatar from "@/components/Avatar";
import ChatDock from "@/components/ChatDock";
import InviteLink from "@/components/InviteLink";
import Menu from "@/components/Menu";
import TeamTabs from "./TeamTabs";

/* 모둠 공간: 위에 이름·모둠원·초대·⋯, 그 아래 탭, 오른쪽에 채팅 (폰은 채팅 단추) */
export default async function TeamLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const members = listMembers(team.id);
  const crew = members.filter((m) => m.role !== "teacher");
  const teacher = roleIn(team.id, user.id) === "teacher";
  const base = `/teams/${team.id}`;
  // 머리 아래 한 줄: 몇 명, 가장 가까운 내는 날
  const due = listDocs(team.id).map((d) => d.due).filter((d): d is string => !!d && daysTo(d) >= 0).sort()[0];
  const dueLabel = due && new Date(due + "T00:00:00").toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
  return (
    <>
      <TeamColors teamId={team.id} />
      <main className="ui-page is-wide team-page">
        <div className="ui-head team-head">
          <Link href="/teams" className="ui-back no-print" aria-label="내 모둠">
            <ChevronLeft size={22} aria-hidden />
          </Link>
          <div className="team-title">
            <h1>{team.name}</h1>
            <p className="team-meta">
              {crew.length}명{dueLabel && `, ${dueLabel}에 내요`}
            </p>
          </div>
          <div className="ui-actions no-print">
            <Link href={`${base}/manage`} className="team-avatars" aria-label={`모둠원 ${crew.length}명`}>
              {crew.slice(0, 5).map((m) => (
                <Avatar key={m.id} name={m.name} />
              ))}
            </Link>
            {!teacher && <InviteLink code={team.invite_code} team={team.name} label="초대" />}
            <Menu className="team-menu" label="모둠 메뉴" icon={<MoreHorizontal size={20} aria-hidden />}>
              <Link href={`${base}/manage`} className="menu-link">
                모둠 관리
              </Link>
              <Link href={`${base}/pass`} className="menu-link">
                모둠 패스
              </Link>
              <Link href={`${base}/manage#leave`} className="menu-link">
                나가기
              </Link>
            </Menu>
          </div>
        </div>
        <TeamTabs teamId={team.id} />
        {team.archived_at && (
          <p className="ui-banner team-archived">
            <span>학년을 끝낸 모둠이에요. 읽기만 할 수 있어요.</span>
            <Link href={`${base}/manage#year`}>되살리기</Link>
          </p>
        )}
        <div className="team-space">
          <div className="team-main">{children}</div>
          <aside className="team-chat no-print" id="chat">
            <ChatDock teamId={team.id} meId={user.id} initial={recentMessages(team.id)} readOnly={teacher} names={members.filter((m) => m.id !== user.id).map((m) => m.name)} docked />
          </aside>
        </div>
      </main>
    </>
  );
}
