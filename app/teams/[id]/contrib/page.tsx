import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, roleIn } from "@/lib/teams";
import { hasPass } from "@/lib/plan";
import { today } from "@/lib/notify";
import { COLUMNS, DEEDS, docShares, partName, summarySentence, teamReport } from "@/lib/contrib";
import { addDeed, seeTask } from "@/app/actions";
import ActionForm from "@/components/ActionForm";
import CopyButton from "@/components/CopyButton";
import PrintButton from "@/components/PrintButton";
import Avatar, { memberColor } from "@/components/Avatar";

export const dynamic = "force-dynamic";

const paint = (style: Record<string, string | number>) => style as React.CSSProperties;

export default async function ContribPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const shares = docShares(team.id);
  const report = teamReport(team.id, shares);
  const pass = hasPass(team.id);
  const teacher = roleIn(team.id, user.id) === "teacher";
  const did = report.flatMap((r) => r.did.map((t) => ({ ...t, name: r.name })));
  const nameOf = new Map(report.map((r) => [r.id, r.name]));

  return (
    <main>
      <Link href={`/teams/${team.id}`} className="crumb no-print">
        {team.name}
      </Link>
      <div className="page-head">
        <div>
          <h1>{team.name} 기여도 보고서</h1>
          <p>글자 수가 아니라 무엇을 했는지로 모았어요. {new Date().toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })} 기준.</p>
        </div>
        <div className="row no-print">
          {pass ? (
            <>
              <PrintButton />
              <a href={`/api/teams/${team.id}/report`} className="btn">
                CSV(엑셀)로 받기
              </a>
            </>
          ) : (
            <Link href={`/teams/${team.id}/pass`} className="btn">
              인쇄·CSV는 모둠 패스로 열려요
            </Link>
          )}
        </div>
      </div>

      <section className="card deeds">
        <h2>누가 무엇을 했나</h2>
        <div className="deeds-wrap">
          <table>
            <thead>
              <tr>
                <td />
                {report.map((r) => (
                  <th key={r.id} scope="col">
                    <Avatar name={r.name} /> {r.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DEEDS.map((d) => {
                const max = Math.max(1, ...report.map(d.n));
                return (
                  <tr key={d.name}>
                    <th scope="row">{d.name}</th>
                    {report.map((r) => (
                      <td key={r.id} className={d.n(r) ? undefined : "none"}>
                        {/* 많이 했을수록 큰 별 */}
                        <svg viewBox="-16 -16 32 32" aria-hidden style={paint({ "--c": memberColor(r.name), "--k": 0.45 + 0.55 * Math.sqrt(d.n(r) / max) })}>
                          {d.n(r) ? <path d="M0-15 1.8-1.8 15 0 1.8 1.8 0 15-1.8 1.8-15 0-1.8-1.8Z" /> : <circle r="2" />}
                        </svg>
                        <span>{d.n(r) ? d.say(r) : <i className="sr-only">없음</i>}</span>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" id="did">
        <h2>앱 밖에서 한 일</h2>
        <p className="muted">실험, 조사, 촬영처럼 앱이 못 본 일을 적어 두세요. 다른 모둠원이 맞다고 눌러 주면 이름이 같이 남아요.</p>
        {did.length > 0 && (
          <ul className="list">
            {did.map((t) => (
              <li key={t.id}>
                <Avatar name={t.name} />
                <span className="grow">
                  {t.title}
                  <small>
                    {t.name}, {t.day}
                  </small>
                </span>
                {t.seen ? (
                  <small>{t.seen} 확인</small>
                ) : !teacher && t.user_id !== user.id ? (
                  <form action={seeTask.bind(null, team.id, t.id)} className="no-print">
                    <button type="submit" className="btn-sm" aria-label={`${t.name}, ${t.title} 맞아요`}>
                      맞아요
                    </button>
                  </form>
                ) : (
                  <small>확인 전</small>
                )}
              </li>
            ))}
          </ul>
        )}
        {!teacher && (
          <div className="no-print did-form">
            <ActionForm
              action={addDeed.bind(null, team.id)}
              submit="적기"
              inline
              fields={[
                { name: "title", label: "내가 한 일", required: true },
                { name: "day", label: "언제", type: "date", value: today() },
              ]}
            />
          </div>
        )}
      </section>

      {shares.length > 0 && (
        <section className="card part-shares">
          <h2>칸마다 누가 썼나</h2>
          <p className="muted">지금 글에 남아 있는 글자로 봐요. 빗금은 AI가 쓴 글이나 가져온 글이에요.</p>
          {shares.map((d) => (
            <div key={d.id}>
              <h3>
                <Link href={`/docs/${d.id}`}>{d.title}</Link>
              </h3>
              {d.parts.map((s, i) => (
                <div key={i} className="part-row">
                  <span>{partName(s)}</span>
                  <span className="who-bar" aria-hidden>
                    {s.by.map((b) => (
                      <span
                        key={String(b.id)}
                        className={b.id === null || !nameOf.has(b.id) ? "none" : undefined}
                        style={{ width: `${(b.n / s.all) * 100}%`, background: b.id !== null && nameOf.has(b.id) ? memberColor(nameOf.get(b.id)!) : undefined }}
                      />
                    ))}
                  </span>
                  <small>
                    {s.by.map((b) => `${b.id === null ? "AI·가져온 글" : (nameOf.get(b.id) ?? "나간 모둠원")} ${Math.round((b.n / s.all) * 100)}%`).join(", ")}
                  </small>
                </div>
              ))}
            </div>
          ))}
        </section>
      )}

      <h2 style={{ margin: "32px 0 12px" }}>한 사람씩</h2>
      <div className="stack">
        {report.map((r) => (
          <section key={r.id} className="card">
            <div className="card-head">
              <h3 className="member-h">
                <Avatar name={r.name} large /> {r.name}
              </h3>
              <span className="no-print">
                <CopyButton text={summarySentence(r)} />
              </span>
            </div>
            <p>{summarySentence(r)}</p>
            <dl className="deed-list">
              {DEEDS.filter((d) => d.n(r) && d.more(r)).map((d) => (
                <div key={d.name}>
                  <dt>
                    {d.name} {d.say(r)}
                  </dt>
                  <dd>{d.more(r)}</dd>
                </div>
              ))}
            </dl>
            <h4>날짜별 활동</h4>
            {r.timeline.length === 0 ? (
              <p className="muted">기록이 없어요.</p>
            ) : (
              <ul className="timeline">
                {r.timeline.map((t) => (
                  <li key={t.day}>
                    <b>{t.day}</b>: {t.items.join(" / ")}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <h2 style={{ margin: "32px 0 12px" }}>숫자로 보기</h2>
      <p className="muted">글자 수가 많다고 기여가 큰 건 아니에요. 참고로만 보세요. AI가 한 일은 사람이 직접 한 일과 따로 셌어요.</p>
      <div className="table-wrap numbers">
        <table>
          <thead>
            <tr>
              {COLUMNS.map(([label]) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.map((r) => (
              <tr key={r.id}>
                {COLUMNS.map(([label, get]) => (
                  <td key={label}>{get(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
