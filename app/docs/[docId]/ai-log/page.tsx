import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { getDoc } from "@/lib/docs";
import { aiLog, aiLogText, ANSWER_AI, JOB_SAID, placed } from "@/lib/aiLog";
import { partsOf } from "@/lib/added";
import type { Job } from "@/lib/request";
import CopyButton from "@/components/CopyButton";
import OutputBar from "@/components/OutputBar";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { accepted: "수락", rejected: "거절", pending: "기다리는 중" };

export default async function AiLogPage({ params }: { params: Promise<{ docId: string }> }) {
  const user = await requireUser();
  const doc = getDoc(Number((await params).docId));
  if (!doc || !roleIn(doc.team_id, user.id)) notFound();
  const log = aiLog(doc.id);
  const text = aiLogText(doc.title, log);

  return (
    <main data-full className="out-page">
      <OutputBar back={`/docs/${doc.id}`} backLabel={doc.title} title="AI 활용 내역">
        <CopyButton text={text} />
      </OutputBar>
      <div className="ui-page is-narrow ai-log-page">
        <section className="ui-sheet">
          <div className="ui-sheet-head">
            <h2>보고서에 붙일 글</h2>
          </div>
          <pre className="ai-log-text">{text}</pre>
        </section>

        <section className="ui-sheet">
          <div className="ui-sheet-head">
            <h2>자세히</h2>
            <span className="ui-meta">
              직접 {log.chars.own.toLocaleString()}자, AI {log.chars.ai.toLocaleString()}자
            </span>
          </div>
          {log.uses.length + log.drafts.length === 0 ? (
            <p className="ui-empty">AI를 쓴 적이 없어요.</p>
          ) : (
            <ol className="timeline">
              {log.drafts.map((d) => {
                const asked = (JSON.parse(d.added) as string[]).map((a) => partsOf(a)[1]);
                return (
                  <li key={`d${d.id}`}>
                    <b>{d.name}</b> <span className="muted">{d.day}, {d.via}</span>
                    <div>{JOB_SAID[d.job as Job | ""]}. {placed(d)}를 넣음</div>
                    {d.request && <blockquote>{d.request}</blockquote>}
                    {asked.length > 0 && <small className="block">재료에 없어서 물어본 것: {asked.join(", ")}</small>}
                  </li>
                );
              })}
              {log.uses.map((u, i) => (
                <li key={i}>
                  <b>{u.name}</b> <span className="muted">{u.day}, {u.via}</span>
                  {u.request && <blockquote>{u.request}</blockquote>}
                  <ul className="ai-log-items">
                    {u.items.map((it, j) => (
                      <li key={j}>
                        <span className={`ui-pill${it.status === "accepted" ? " is-ok" : ""}`}>{STATUS[it.status] ?? it.status}</span>{" "}
                        {it.find ? <del>{it.find}</del> : <span className="ui-meta">(끝에 덧붙임)</span>} <ins>{it.replace}</ins>
                        {it.reason && <small className="block">{it.reason}</small>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </section>

        {log.answers.length > 0 && (
          <section className="ui-sheet">
            <div className="ui-sheet-head">
              <h2>
                질문에 답해 채운 곳<span className="ui-num">{log.answers.length}</span>
              </h2>
            </div>
            <ol className="timeline">
              {log.answers.map((a, i) => (
                <li key={i}>
                  <b>{a.name}</b> <span className="muted">{a.day}{a.ai ? `, ${ANSWER_AI[a.ai]}` : ""}</span>
                  <blockquote>{a.question}</blockquote>
                  <div>{a.text}</div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </main>
  );
}
