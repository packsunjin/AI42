import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { getDoc } from "@/lib/docs";
import { aiLog, aiLogText, ANSWER_AI, JOB_SAID, placed } from "@/lib/aiLog";
import { partsOf } from "@/lib/added";
import type { Job } from "@/lib/request";
import CopyButton from "@/components/CopyButton";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { accepted: "수락", rejected: "거절", pending: "기다리는 중" };

export default async function AiLogPage({ params }: { params: Promise<{ docId: string }> }) {
  const user = await requireUser();
  const doc = getDoc(Number((await params).docId));
  if (!doc || !roleIn(doc.team_id, user.id)) notFound();
  const log = aiLog(doc.id);
  const text = aiLogText(doc.title, log);

  return (
    <main className="narrow">
      <Link href={`/docs/${doc.id}`} className="crumb">
        {doc.title}
      </Link>
      <div className="page-head">
        <div>
          <h1>AI 활용 내역</h1>
          <p>
            이 문서에서 누가 어떤 AI에게 무엇을 부탁했고, 그중 무엇이 들어갔는지 자동으로 모았어요. 수행평가 보고서 끝에 붙여서
            내세요.
          </p>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>보고서에 붙일 글</h2>
          <CopyButton text={text} />
        </div>
        <pre className="ai-log-text">{text}</pre>
        <p className="muted" style={{ marginTop: 10 }}>
          2025년 12월 교육부 &apos;수행평가 시 AI 활용 관리 방안&apos;은 AI를 쓴 과정을 밝히도록 하고 있어요. 적는 양식은
          정해져 있지 않으니, 선생님이 정한 양식이 있으면 그것을 따르세요.
        </p>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h2>자세히</h2>
          <small>
            직접 쓴 글자 {log.chars.own.toLocaleString()}자, {log.drafts.length ? "AI가 쓴 글자" : "AI 제안으로 들어간 글자"} {log.chars.ai.toLocaleString()}자
          </small>
        </div>
        {log.uses.length + log.drafts.length === 0 ? (
          <p className="empty">글자리 안에서는 아직 AI를 쓰지 않았어요.</p>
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
                      <span className={`badge ${it.status === "accepted" ? "badge-ok" : ""}`}>{STATUS[it.status] ?? it.status}</span>{" "}
                      {it.find ? <del>{it.find}</del> : <span className="muted">(끝에 덧붙임)</span>} <ins>{it.replace}</ins>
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
        <section className="card" style={{ marginTop: 16 }}>
          <h2>질문에 답해서 직접 채운 곳 {log.answers.length}곳</h2>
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
    </main>
  );
}
