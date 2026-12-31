import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getTeamFor, listMembers, roleIn } from "@/lib/teams";
import { getMeeting, meetingTasks, prevMeeting } from "@/lib/meeting";
import { today } from "@/lib/notify";
import { dayLabel } from "@/lib/when";
import MeetingEditor from "@/components/MeetingEditor";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import CopyButton from "@/components/CopyButton";
import { meetingRecord } from "@/lib/minutes";
import { deleteMeeting, loadMeeting, meetingToTasks, saveMeetingField } from "../actions";

export const dynamic = "force-dynamic";

/* 회의록 한 장. 칸마다 바로 저장되고 같이 보는 모둠원 화면도 따라 바뀐다 */
export default async function MeetingPage({ params }: { params: Promise<{ id: string; mid: string }> }) {
  const user = await requireUser();
  const p = await params;
  const team = getTeamFor(Number(p.id), user.id);
  if (!team) notFound();
  const m = getMeeting(team.id, Number(p.mid));
  if (!m) notFound();
  const teacher = roleIn(team.id, user.id) === "teacher";
  const crew = listMembers(team.id)
    .filter((x) => x.role !== "teacher")
    .map((x) => ({ id: x.id, name: x.name }));
  const prev = prevMeeting(team.id, m);
  const prevTasks = prev ? meetingTasks(prev.id) : [];

  return (
    <>
      <p className="mtg-back no-print">
        <Link href={`/teams/${team.id}/meetings`}>
          <ChevronLeft size={16} aria-hidden />
          회의록
        </Link>
      </p>
      <MeetingEditor
        teamId={team.id}
        me={user.id}
        canEdit={!teacher}
        today={today()}
        crew={crew}
        initial={m}
        initialTasks={meetingTasks(m.id)}
        prev={prev ? { day: dayLabel(prev.day), tasks: prevTasks } : null}
        save={saveMeetingField.bind(null, team.id, m.id)}
        load={loadMeeting.bind(null, team.id, m.id)}
        toTasks={meetingToTasks.bind(null, team.id, m.id)}
      />
      {!teacher && (
        <div className="mtg-foot no-print">
          <p className="mtg-del" id="mtg-record">
            <CopyButton text={meetingRecord(m, crew, user.name)} label="활동 기록 복사" />
          </p>
          <form action={deleteMeeting.bind(null, team.id, m.id)} className="mtg-del">
            <ConfirmSubmit label="회의록 지우기" question={`${dayLabel(m.day)} 회의록을 지울까요? 만든 할 일은 남아요.`} className="btn btn-sm btn-quiet" />
          </form>
        </div>
      )}
    </>
  );
}
