import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, listMembers, roleIn } from "@/lib/teams";
import { myPeer, PEER_ASKS, PEER_SCORES, peerReport } from "@/lib/peer";
import { hasPass } from "@/lib/plan";
import { today } from "@/lib/notify";
import { COLUMNS, DEEDS, docShares, partName, summarySentence, teamReport } from "@/lib/contrib";
import { addDeed, askPeer, savePeer, seeTask } from "@/app/actions";
import PeerForm from "@/components/PeerForm";
import ActionForm from "@/components/ActionForm";
import CopyButton from "@/components/CopyButton";
import Deeds from "@/components/Deeds";
import PrintButton from "@/components/PrintButton";
import Avatar, { memberColor } from "@/components/Avatar";

export const dynamic = "force-dynamic";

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
  const peer = peerReport(team.id);
  const mine = myPeer(team.id, user.id);
  const hasTeacher = listMembers(team.id).some((m) => m.role === "teacher");
  // 선생님이 보는 서로 평가 옆에 앱이 본 일을 나란히
  const seen = (id: number) => {
    const r = report.find((x) => x.id === id);
    return r ? DEEDS.filter((d) => d.n(r)).map((d) => `${d.name} ${d.say(r)}`).join(", ") || "아직 없음" : "";
  };
  const one = (v: number | null) => (v === null ? "-" : v.toFixed(1));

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
        <Deeds people={report.map((r) => r.name)} rows={DEEDS.map((d) => ({ name: d.name, cells: report.map((r) => ({ n: d.n(r), say: d.say(r) })) }))} />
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

      {teacher ? (
        <section className="card" id="peer">
          <h2>서로 평가</h2>
          <p className="muted">
            학생 {peer.total}명 중 {peer.gave}명이 냈어요{peer.missing.length > 0 && ` (아직: ${peer.missing.map((m) => m.name).join(", ")})`}. 점수는 1~3, 동료가 준 것의 평균이에요. 학생들은 서로의 평가를 볼 수 없어요.
          </p>
          {peer.missing.length > 0 && (
            <div className="no-print peer-remind">
              <ActionForm action={askPeer.bind(null, team.id)} fields={[]} submit="아직 안 낸 학생에게 알리기" inline />
            </div>
          )}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>이름</th>
                  {PEER_ASKS.map(([short]) => (
                    <th key={short}>{short}</th>
                  ))}
                  <th>자기 평가</th>
                  <th className="peer-seen">앱이 본 일</th>
                </tr>
              </thead>
              <tbody>
                {peer.lines.map((l) => (
                  <tr key={l.id}>
                    <td>{l.name}</td>
                    {l.avg.map((v, k) => (
                      <td key={k}>{one(v)}</td>
                    ))}
                    <td>
                      {l.self ? l.self.join(" / ") : "-"}
                      {l.gap && <small> 동료 평균보다 1점 넘게 높음</small>}
                    </td>
                    <td className="peer-seen">{seen(l.id)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {peer.lines.map(
            (l) =>
              (l.got.length > 0 || l.selfNote) && (
                <details key={l.id} className="peer-got">
                  <summary>
                    {l.name}: 받은 평가 {l.got.length}개
                  </summary>
                  <ul>
                    {l.got.map((g, i) => (
                      <li key={i}>
                        {g.from}: {g.s.join(" / ")}
                        {g.note && ` "${g.note}"`}
                      </li>
                    ))}
                    {l.selfNote && <li>자기 평가: &quot;{l.selfNote}&quot;</li>}
                  </ul>
                </details>
              ),
          )}
        </section>
      ) : (
        peer.total > 0 && (
          <section className="card no-print" id="peer">
            <h2>서로 평가</h2>
            <p className="muted">
              모둠원마다(나도) 세 가지를 골라 주세요. {hasTeacher ? "낸 평가는 선생님만 보고, 선생님은 누가 썼는지도 봐요." : "선생님이 이 모둠에 들어오면 선생님만 봐요. 선생님은 누가 썼는지도 봐요."} 모둠원끼리는 서로 볼 수 없어요. 학생 {peer.total}명 중 {peer.gave}명이 냈어요.
            </p>
            <PeerForm action={savePeer.bind(null, team.id)} submit={mine.at ? "고쳐서 내기" : "평가 내기"}>
              {peer.lines.map((m) => (
                <fieldset key={m.id} className="peer-one">
                  <legend>{m.id === user.id ? "나 (자기 평가)" : m.name}</legend>
                  {PEER_ASKS.map(([short, ask], k) => (
                    <p key={short} className="peer-ask" role="radiogroup" aria-label={`${m.id === user.id ? "나" : m.name}: ${ask}`}>
                      <span>{ask}</span>
                      {[1, 2, 3].map((n) => (
                        <label key={n}>
                          <input type="radio" name={`s${k}-${m.id}`} value={n} required defaultChecked={mine.of.get(m.id)?.s[k] === n} /> {PEER_SCORES[n]}
                        </label>
                      ))}
                    </p>
                  ))}
                  <label>
                    한 줄 (안 써도 돼요)
                    <input name={`note-${m.id}`} maxLength={100} defaultValue={mine.of.get(m.id)?.note ?? ""} placeholder={m.id === user.id ? "내가 잘한 것, 아쉬운 것" : "잘한 것, 고마운 것, 아쉬운 것"} />
                  </label>
                </fieldset>
              ))}
            </PeerForm>
            {mine.at && <small>마지막으로 낸 때: {Number(mine.at.slice(5, 7))}월 {Number(mine.at.slice(8, 10))}일 {mine.at.slice(11, 16)}</small>}
          </section>
        )
      )}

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
