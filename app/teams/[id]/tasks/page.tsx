import "next/link"; // 속도: 이 화면 묶음에 Link를 넣는다 (없으면 Next.js가 위쪽 화면의 JS를 같이 실어 보낸다)
import { notFound } from "next/navigation";
import { Check, X } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getTeamFor, listMembers, roleIn } from "@/lib/teams";
import { listTasks } from "@/lib/tasks";
import { addTask, removeTask, toggleTask } from "@/app/actions";
import ActionForm from "@/components/ActionForm";
import Dday from "@/components/Dday";
import SchedulePlan from "@/components/SchedulePlan";
import { unplanned } from "@/lib/scheduleDb";
import { today } from "@/lib/notify";

export const dynamic = "force-dynamic";

/* 할 일 탭. 채팅에서 뽑힌 일도 여기로 (lib/chatTask.ts) */
export default async function TasksPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ plan?: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const teacher = roleIn(team.id, user.id) === "teacher";
  const tasks = listTasks(team.id);
  const crew = listMembers(team.id).filter((m) => m.role !== "teacher");
  const done = tasks.filter((t) => t.done).length;
  const want = Number((await searchParams).plan) || 0;
  const plans = teacher ? [] : unplanned(team.id);

  return (
    <section className="ui-sheet" id="tasks" aria-labelledby="tasks-h">
      <div className="ui-sheet-head">
        <h2 id="tasks-h">
          할 일{tasks.length > 0 && <span className="ui-num">{done}/{tasks.length}</span>}
        </h2>
      </div>
      {tasks.length === 0 ? (
        <p className="ui-empty">할 일이 없어요.</p>
      ) : (
        <ul className="ui-list tasks">
          {tasks.map((t) => (
            <li key={t.id} className={t.done ? "ui-row done" : "ui-row"}>
              {!teacher ? (
                <form action={toggleTask.bind(null, team.id, t.id)}>
                  <button type="submit" className="check-btn" aria-label={t.done ? `${t.title} 다시 열기` : `${t.title} 끝내기`}>
                    {t.done ? <Check size={14} strokeWidth={3} aria-hidden /> : null}
                  </button>
                </form>
              ) : (
                <span className={t.done ? "check-btn on" : "check-btn"} aria-hidden>
                  {t.done ? <Check size={14} strokeWidth={3} /> : null}
                </span>
              )}
              <span className="ui-row-main task-title">
                <span className="ui-row-title">{t.done ? <s>{t.title}</s> : t.title}</span>
                <span className="ui-row-meta">{t.assignee ?? "맡은 사람 없음"}</span>
              </span>
              <span className="ui-row-end">
                {t.due && !t.done && <Dday due={t.due} />}
                {!teacher && (
                  <form action={removeTask.bind(null, team.id, t.id)}>
                    <button type="submit" className="icon-btn" aria-label={`${t.title} 지우기`}>
                      <X size={18} aria-hidden />
                    </button>
                  </form>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {plans.map((d) => (
        <SchedulePlan key={d.id} teamId={team.id} docId={d.id} title={d.title} kind={d.kind} due={d.due} today={today()} open={d.id === want} mates={crew.map((m) => ({ id: m.id, name: m.name }))} />
      ))}
      {!teacher && (
        <details className="task-add">
          <summary className="btn btn-sm btn-quiet">할 일 추가</summary>
          <ActionForm
            action={addTask.bind(null, team.id)}
            submit="추가"
            fields={[
              { name: "title", label: "할 일", required: true },
              { name: "assignee", label: "맡을 사람", options: [["", "없음"], ...crew.map((m) => [String(m.id), m.name] as [string, string])] },
              { name: "due", label: "마감 (선택)", type: "date" },
            ]}
          />
        </details>
      )}
    </section>
  );
}
