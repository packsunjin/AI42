import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { KINDS, search } from "@/lib/search";

export const dynamic = "force-dynamic";
export const metadata = { title: "찾기 | 글자리" };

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
    <main className="ui-page is-narrow">
      <div className="ui-head">
        <h1>찾기</h1>
      </div>
      <form action="/search" className="acc-search" role="search">
        <input type="search" name="q" defaultValue={q} maxLength={50} autoFocus={!q} enterKeyHint="search" placeholder="문서, 할 일, 채팅, 자료" aria-label="찾을 말" />
        <button type="submit">찾기</button>
      </form>
      {q &&
        (hits.length === 0 ? (
          <p className="ui-sheet ui-empty">&quot;{q}&quot; 결과 없음</p>
        ) : (
          KINDS.map((k) => {
            const of = hits.filter((h) => h.kind === k);
            return (
              of.length > 0 && (
                <section key={k} className="ui-sheet search-group">
                  <div className="ui-sheet-head">
                    <h2>
                      {k}
                      <span className="ui-num">{of.length}</span>
                    </h2>
                  </div>
                  <ul className="ui-list">
                    {of.map((h, i) => (
                      <li key={i}>
                        <Link href={h.link} className="ui-row">
                          <span className="ui-row-main">
                            <span className="ui-row-title">
                              <Marked text={h.title} q={q} />
                            </span>
                            {h.text && (
                              <span className="ui-row-meta search-text">
                                <Marked text={h.text} q={q} />
                              </span>
                            )}
                          </span>
                          <span className="ui-meta">{h.team}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            );
          })
        ))}
    </main>
  );
}
