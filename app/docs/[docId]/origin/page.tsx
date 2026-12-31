import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { getDoc } from "@/lib/docs";
import { byAi, hasOrigin, srcLine, type Origin } from "@/lib/origin";
import CopyButton from "@/components/CopyButton";
import OutputBar from "@/components/OutputBar";
import { originData } from "./data";
import "@/app/styles/origin.css";

export const dynamic = "force-dynamic";

const TABS: [string, string, (o: Origin) => boolean][] = [
  ["", "전체", () => true],
  ["ai", "AI", byAi],
  ["none", "기록 없음", (o) => !hasOrigin(o)],
];

export default async function OriginPage({ params, searchParams }: { params: Promise<{ docId: string }>; searchParams: Promise<{ f?: string }> }) {
  const user = await requireUser();
  const doc = getDoc(Number((await params).docId));
  if (!doc || !roleIn(doc.team_id, user.id)) notFound();
  const f = (await searchParams).f ?? "";
  const { origins } = originData(doc);
  const tab = TABS.find((t) => t[0] === f) ?? TABS[0];
  const shown = origins.filter(tab[2]);
  const copy = [`근거: ${doc.title}`, ...origins.map((o) => [o.text, ...o.src.map((s) => `  - ${srcLine(s)}`)].join("\n"))].join("\n\n");

  return (
    <main data-full className="out-page">
      <OutputBar back={`/docs/${doc.id}`} backLabel={doc.title} title="근거">
        <CopyButton text={copy} />
      </OutputBar>
      <div className="ui-page is-narrow origin-page">
        <section className="ui-sheet">
          <nav className="ui-tabs">
            {TABS.map(([key, name, pick]) => (
              <Link key={key} href={`/docs/${doc.id}/origin${key ? `?f=${key}` : ""}`} aria-current={key === tab[0] ? "page" : undefined}>
                {name} {origins.filter(pick).length}
              </Link>
            ))}
          </nav>
          {shown.length === 0 ? (
            <p className="ui-empty">없어요.</p>
          ) : (
            <ol className="ui-list">
              {shown.map((o, i) => (
                <li key={o.from}>
                  {o.head && o.head !== shown[i - 1]?.head && <div className="ui-meta origin-head">{o.head}</div>}
                  <div className="ui-row">
                    <div className="ui-row-main">
                      <span className="ui-row-title">
                        {o.kind !== "문장" && <span className="ui-pill">{o.kind}</span>} {o.text}
                      </span>
                      <ul className="origin-src">
                        {o.src.map((s, j) => (
                          <li key={j} className="ui-row-meta">
                            {(s.k === "suggest" || s.k === "draft" || (s.k === "answer" && s.ai > 0)) && <span className="ui-pill is-ai">AI</span>} {srcLine(s)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </main>
  );
}
