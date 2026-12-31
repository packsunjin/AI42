import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listActivities } from "@/lib/activity";
import ActivityRecord from "@/components/ActivityRecord";
import "../fit/fit.css";
import "./activity.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "창체 기록 | 글자리" };

/** 창의적 체험활동: 자율·자치, 동아리, 진로에서 한 일을 적고, 영역마다 특기사항 초안을 한도에 맞춘다 */
export default async function ActivityPage() {
  const user = await requireUser("/record/activity");
  return (
    <main className="ui-page is-narrow rec act">
      <div className="ui-head">
        <Link href="/record" className="ui-back" aria-label="내 기록">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>창체 기록</h1>
      </div>
      <ActivityRecord acts={listActivities(user.id)} career={user.career} />
    </main>
  );
}
