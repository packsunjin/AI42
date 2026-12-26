import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { KINDS, search } from "@/lib/search";

export const dynamic = "force-dynamic";
export const metadata = { title: "찾기 — 글자리" };

/** 찾은 낱말에 표시 */
function Marked({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>;
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const q = String((await searchParams).q ?? "").replace(/\s+/g, " ").trim().slice(0, 50);
  const hits = search(user.id, q);
  return (
    <main className="narrow">
      <div className="page-head">
        <div>
          <h1>찾기</h1>
          <p>내 모둠의 문서, 할 일, 채팅, 댓글, 올린 자료 이름에서 찾아요.</p>
        </div>
      </div>
      <form action="/search" className="form form-inline search-form" role="search">
        <p>
          <label>
            찾을 말
            <input type="search" name="q" defaultValue={q} maxLength={50} autoFocus={!q} enterKeyHint="search" />
          </label>
        </p>
        <button type="submit">찾기</button>
      </form>
      {q &&
        (hits.length === 0 ? (
          <p className="empty">&quot;{q}&quot;이(가) 들어간 것을 찾지 못했어요.</p>
        ) : (
          KINDS.map((k) => {
            const of = hits.filter((h) => h.kind === k);
            return (
              of.length > 0 && (
                <section key={k} className="card search-group">
                  <h2>
                    {k} {of.length}개
                  </h2>
                  <ul className="list">
                    {of.map((h, i) => (
                      <li key={i}>
                        <a href={h.link} className="grow">
                          <b>
                            <Marked text={h.title} q={q} />
                          </b>
                          {h.text && (
                            <span className="search-text">
                              <Marked text={h.text} q={q} />
                            </span>
                          )}
                          <small>{h.team}</small>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            );
          })
        ))}
      {!q && (
        <p className="muted">
          예: 실험 날짜, 자료 이름, 친구가 채팅에 남긴 말. <Link href="/teams">내 모둠으로 가기</Link>
        </p>
      )}
    </main>
  );
}
