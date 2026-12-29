import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, roleIn } from "@/lib/teams";
import { listDocs } from "@/lib/docs";
import { createDoc } from "@/app/actions";
import { progressOf, todosOf } from "@/lib/next";
import { IMPORT_ACCEPT } from "@/lib/importDoc";
import ActionForm from "@/components/ActionForm";
import Carry from "@/components/Carry";
import Time from "@/components/Time";
import Dday from "@/components/Dday";
import { passOf } from "@/lib/plan";
import { KINDS, kindOf } from "@/lib/templates";
import { upcomingMeets } from "@/lib/meet";
import { whenLabel } from "@/lib/when";
import HashGo from "./HashGo";

export const dynamic = "force-dynamic";

/* 보고서 탭: 문서마다 채운 칸과 다음에 할 것. 머리·탭·채팅은 layout.tsx */
export default async function TeamPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();

  const docs = listDocs(team.id);
  const teacher = roleIn(team.id, user.id) === "teacher";
  const pass = passOf(team.id);
  const justPaid = (await searchParams).paid === "1";
  // 문서마다 다음에 할 것 (lib/next.ts). 문서가 아닌 것(친구가 한 일 확인)은 위에 한 줄
  const todos = teacher ? [] : todosOf(team.id, user.id, 40);
  const nextOf = new Map(todos.flatMap((t) => (t.docId ? [[t.docId, t] as const] : [])));
  const did = todos.find((t) => t.id.startsWith("did:"));
  const meet = upcomingMeets(team.id)[0];
  const until = pass.expires_at ? new Date(pass.expires_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" }) : "";

  return (
    <>
      <HashGo teamId={team.id} />
      {meet && (
        <p className="ui-banner">
          <span>
            다음 모임 {whenLabel(meet.day, meet.from, meet.to)}
            {meet.place && `, ${meet.place}`}
          </span>
          <Link href={`/teams/${team.id}/meet`}>보기</Link>
        </p>
      )}
      {justPaid && pass.active && <p className="ui-banner">모둠 패스 {until}까지</p>}
      {teacher && <p className="ui-banner">선생님 보기 (읽기 전용)</p>}
      {did && (
        <p className="ui-banner">
          <span>{did.head}</span>
          <Link href={did.href}>{did.go}</Link>
        </p>
      )}
      {!teacher && <Carry teamId={team.id} />}

      <section className="ui-sheet" id="docs" aria-labelledby="docs-h">
        <div className="ui-sheet-head docs-head">
          <h2 id="docs-h">
            보고서{docs.length > 0 && <span className="ui-num">{docs.length}</span>}
          </h2>
          {!teacher && (
            <details className="new-doc" open={docs.length === 0}>
              <summary className="btn btn-sm">새 보고서</summary>
              <ActionForm
                action={createDoc.bind(null, team.id)}
                submit="보고서 만들기"
                fields={[
                  { name: "kind", label: "종류", options: KINDS.map((k) => [k.id, k.label]) },
                  { name: "title", label: "제목", required: true, placeholder: "콩나물 성장과 빛의 색" },
                  { name: "day", label: "내는 날 (선택)", type: "date" },
                  { name: "file", label: "받은 양식 (선택, .hwp .hwpx .docx)", type: "file", accept: IMPORT_ACCEPT },
                ]}
              />
            </details>
          )}
        </div>
        {docs.length === 0 ? (
          <p className="ui-empty">보고서가 없어요.</p>
        ) : (
          <ul className="ui-list doc-rows">
            {docs.map((d, i) => {
              const t = nextOf.get(d.id);
              const p = i < 20 ? progressOf(d) : null;
              return (
                <li key={d.id} className="ui-row">
                  <div className="ui-row-main">
                    <Link href={`/docs/${d.id}`} className="ui-row-title">
                      {d.title}
                    </Link>
                    <span className="ui-row-meta doc-meta">
                      {p && p.of > 0 && (
                        <span className="doc-prog">
                          <span className="ui-bar" aria-hidden>
                            <i style={{ width: `${(p.n / p.of) * 100}%` }} />
                          </span>
                          {p.n}/{p.of}칸
                        </span>
                      )}
                      <span>
                        {kindOf(d.kind).label}, {d.creator_name}, <Time value={d.updated_at} />
                      </span>
                    </span>
                  </div>
                  <div className="ui-row-end">
                    {d.due && <Dday due={d.due} />}
                    {!teacher && (
                      <Link href={t?.href ?? `/docs/${d.id}`} className="btn btn-sm">
                        {t ? t.head : "열기"}
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
