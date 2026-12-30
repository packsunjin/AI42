import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { myStory } from "@/lib/summary";
import { booksByDoc } from "@/lib/reading";
import { followLinks } from "@/lib/followUp";

export const dynamic = "force-dynamic";
export const metadata = { title: "내 탐구 흐름 | 글자리" };

/** 모둠과 상관없이 내 보고서를 날짜 순으로. 같은 키워드가 나온 보고서는 이어지는 탐구로 묶는다 */
export default async function StoryPage() {
  const user = await requireUser("/story");
  const { items, links } = myStory(user.id);
  const title = new Map(items.map((i) => [i.id, i.title]));
  const chain = followLinks(items.map((i) => i.id)); // "이어서 보고서 만들기"로 이은 것
  const later = new Set([...links, ...chain].map((l) => l.from));
  const books = booksByDoc(user.id);
  return (
    <main className="ui-page is-narrow rec story">
      <div className="ui-head">
        <Link href="/record" className="ui-back" aria-label="내 기록">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>내 탐구 흐름</h1>
        <div className="ui-actions">
          <Link href="/story/sky" className="btn-sm">
            진로 별자리
          </Link>
          <Link href="/record/fit" className="btn-sm">
            세특 맞추기
          </Link>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="ui-sheet ui-empty">쓴 보고서가 없어요</p>
      ) : (
        <ol className="ui-sheet story-list">
          {items.map((i) => {
            const from = links.filter((l) => l.to === i.id);
            const before = chain.filter((l) => l.to === i.id);
            const after = chain.filter((l) => l.from === i.id);
            return (
              <li key={i.id} className={before.length || after.length ? "story-item is-chain" : "story-item"} data-id={i.id}>
                <p className="ui-meta">
                  {i.day} {i.team}
                </p>
                <h2>
                  <Link href={`/docs/${i.id}`}>{i.title}</Link>
                </h2>
                <p className="story-chips">
                  <span className="who-chip">{i.kind}</span>
                  {i.words.map((w) => (
                    <span key={w} className="who-chip">
                      {w}
                    </span>
                  ))}
                </p>
                {before.length > 0 && (
                  <p className="story-link story-prev">
                    앞선 탐구:{" "}
                    {before.map((l, k) => (
                      <span key={l.from}>
                        {k > 0 && ", "}
                        <Link href={`/docs/${l.from}`}>{title.get(l.from)}</Link>
                      </span>
                    ))}
                  </p>
                )}
                {after.length > 0 && (
                  <p className="story-link story-after">
                    이어서 쓴 보고서:{" "}
                    {after.map((l, k) => (
                      <span key={l.to}>
                        {k > 0 && ", "}
                        <Link href={`/docs/${l.to}`}>{title.get(l.to)}</Link>
                      </span>
                    ))}
                  </p>
                )}
                {from.length > 0 && (
                  <p className="story-link">
                    이어지는 탐구:{" "}
                    {from.map((l, k) => (
                      <span key={l.from}>
                        {k > 0 && ", "}
                        {title.get(l.from)} ({l.words.join(", ")})
                      </span>
                    ))}
                  </p>
                )}
                {books.has(i.id) && (
                  <p className="story-link story-books">
                    읽은 책:{" "}
                    {books.get(i.id)!.map((b, k) => (
                      <span key={b.id}>
                        {k > 0 && ", "}
                        {b.title} ({b.role})
                      </span>
                    ))}
                  </p>
                )}
                {!later.has(i.id) && i.next && <p className="story-next">후속 주제: {i.next}</p>}
                <p>
                  <Link href={`/me/summary/${i.id}`} className="btn-sm">
                    활동 요약
                  </Link>{" "}
                  <Link href={`/reading?doc=${i.id}`} className="btn-sm">
                    책 잇기
                  </Link>
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </main>
  );
}
