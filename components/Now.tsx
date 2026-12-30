import Link from "next/link";
import { setDue } from "@/app/actions";
import type { Todo } from "@/lib/next";
import { daysTo, myTasks } from "@/lib/tasks";
import { unplanned } from "@/lib/scheduleDb";
import ActionForm from "./ActionForm";
import Dday from "./Dday";
import InviteLink from "./InviteLink";

/** 이어서 하기: 제일 급한 것 하나. 나머지는 홈의 내 할 일에 줄로 */
export default function Now({ todo: top, me }: { todo?: Todo; me?: number }) {
  // 오늘 할 일: 내가 맡은 일 중 오늘까지거나 지난 것. 일정 짜기: 내는 날이 있는데 일정이 없는 보고서 하나
  const due = me ? myTasks(me).filter((t) => t.due && daysTo(t.due) <= 0) : [];
  const plan = me ? unplanned(0, me)[0] : undefined;
  if (!top && !due.length && !plan) return null;
  return (
    <>
      {due.length > 0 && (
        <section className="ui-sheet now-today" aria-labelledby="now-today-h">
          <div className="ui-sheet-head">
            <h2 id="now-today-h">
              오늘 할 일<span className="ui-num">{due.length}</span>
            </h2>
          </div>
          <ul className="ui-list">
            {due.slice(0, 5).map((t) => (
              <li key={t.id} className="ui-row">
                <Link href={`/teams/${t.team_id}/tasks`} className="ui-row-main">
                  <span className="ui-row-title">{t.title}</span>
                  <span className="ui-row-meta">{t.team}</span>
                </Link>
                <Dday due={t.due!} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {plan && (
        <section className="ui-sheet now-plan" aria-label="일정 짜기">
          <div className="ui-row">
            <span className="ui-row-main">
              <span className="ui-row-title">{plan.title}</span>
              <span className="ui-row-meta">{plan.team}, 일정이 아직 없어요</span>
            </span>
            <span className="ui-row-end">
              <Dday due={plan.due} />
              <Link href={`/teams/${plan.team_id}/tasks?plan=${plan.id}#plan-${plan.id}`} className="btn">
                일정 짜기
              </Link>
            </span>
          </div>
        </section>
      )}
      {top && <NowTop top={top} />}
    </>
  );
}

function NowTop({ top }: { top: Todo }) {
  return (
    <section className="ui-sheet now" aria-label="이어서 하기">
      <div className="ui-sheet-head">
        <h2>이어서 하기</h2>
        {top.docId && (
          <details className="now-due">
            <summary>{top.due ? "내는 날 바꾸기" : "내는 날 정하기"}</summary>
            <ActionForm action={setDue.bind(null, top.docId)} submit="저장" inline fields={[{ name: "day", label: "내는 날", type: "date", value: top.due ?? "" }]} />
          </details>
        )}
      </div>
      <div className="ui-row">
        <div className="ui-row-main">
          <span className="ui-row-title">{top.head}</span>
          <span className="ui-row-meta">
            {top.from}
            {top.part && `, ${top.part.n}/${top.part.of}칸`}
            {top.say && `, ${top.say}`}
            {top.more.map(([label, href]) => (
              <span key={href}>
                , <Link href={href}>{label}</Link>
              </span>
            ))}
          </span>
          {top.part && (
            <span className="ui-bar now-bar" aria-hidden>
              <i style={{ width: `${Math.round((top.part.n / top.part.of) * 100)}%` }} />
            </span>
          )}
        </div>
        <div className="ui-row-end">
          {top.due && <Dday due={top.due} />}
          {top.invite ? (
            <InviteLink code={top.invite} team={top.from} />
          ) : (
            <Link href={top.href} className="btn btn-primary">
              {top.go}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
