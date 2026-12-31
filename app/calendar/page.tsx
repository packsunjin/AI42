import "next/link"; // 속도: 이 화면 묶음에 Link를 넣는다 (없으면 Next.js가 위쪽 화면의 JS를 같이 실어 보낸다)
import { requireUser } from "@/lib/auth";
import { calendarItems, listExams } from "@/lib/calendar";
import { today } from "@/lib/notify";
import CalendarView from "@/components/CalendarView";
import "./calendar.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "수행평가 달력 | 글자리" };

/** 모든 모둠의 내는 날, 내가 맡은 할 일 마감을 한 달력에. 한 주에 몰리거나 시험 기간에 겹치면 알려 준다 */
export default async function CalendarPage() {
  const user = await requireUser("/calendar");
  const now = today();
  return (
    <main className="ui-page is-wide cal">
      <div className="ui-head">
        <h1>수행평가 달력</h1>
      </div>
      <CalendarView items={calendarItems(user.id, now)} exams={listExams(user.id)} today={now} />
    </main>
  );
}
