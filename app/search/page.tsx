import Link from "next/link";
import { CheckSquare, FileText, MessageCircle, MessageSquare, Paperclip, Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { KINDS, search } from "@/lib/search";
import Arrows from "./Arrows";

export const dynamic = "force-dynamic";
export const metadata = { title: "찾기 | 글자리" };

const ICON = { 문서: FileText, "할 일": CheckSquare, 채팅: MessageSquare, 댓글: MessageCircle, 자료: Paperclip } as const;

/** 찾은 낱말에 표시 */
function Marked({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>;
}

/** 찾기: 위는 입력칸, 아래는 종류마다 묶은 결과. 위아래 화살표로 옮겨 다닌다 (Arrows) */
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
        <Search size={18} aria-hidden />
        <input type="search" name="q" defaultValue={q} maxLength={50} autoFocus={!q} enterKeyHint="search" placeholder="문서, 할 일, 채팅, 자료" aria-label="찾을 말" autoComplete="off" />
      </form>
      {q &&
        (hits.length === 0 ? (
          <p className="ui-sheet ui-empty">&quot;{q}&quot; 결과 없음</p>
        ) : (
          <div className="ui-sheet search-all">
            {KINDS.map((k) => {
              const of = hits.filter((h) => h.kind === k);
              const Icon = ICON[k];
              return (
                of.length > 0 && (
                  <section key={k} className="search-group">
                    <h2>
                      {k}
                      <span className="ui-num">{of.length}</span>
                    </h2>
                    <ul className="ui-list">
                      {of.map((h, i) => (
                        <li key={i}>
                          <Link href={h.link} className="ui-row">
                            <Icon size={18} className="search-ic" aria-hidden />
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
                            <span className="search-team">{h.team}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              );
            })}
          </div>
        ))}
      <Arrows />
    </main>
  );
}
