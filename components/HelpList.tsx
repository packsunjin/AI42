"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import type { HelpGroup } from "@/lib/help";

/** 띄어쓰기와 대소문자를 빼고 비교 */
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");

/** 도움말 목록: 찾기 칸으로 거르고, #질문id 로 오면 그 질문을 펼친다 */
export default function HelpList({ groups }: { groups: HelpGroup[] }) {
  const [q, setQ] = useState("");
  const [hash, setHash] = useState("");
  useEffect(() => {
    const on = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      setHash(h);
      if (h) requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView({ block: "start" }));
    };
    on();
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const k = norm(q);
  const shown = groups.map((g) => ({ ...g, items: g.items.filter((it) => !k || norm(it.q + it.a).includes(k)) })).filter((g) => g.items.length);
  const n = shown.reduce((s, g) => s + g.items.length, 0);

  return (
    <>
      <div className="acc-search" role="search">
        <Search size={18} aria-hidden />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="궁금한 것 찾기" aria-label="도움말 찾기" autoComplete="off" enterKeyHint="search" />
      </div>
      <nav className="ui-tabs" aria-label="묻는 사람">
        {groups.map((g) => (
          <a key={g.id} href={`#${g.id}`} aria-current={hash === g.id ? "location" : undefined}>
            {g.name}
          </a>
        ))}
      </nav>
      {q && (
        <p className="ui-meta" role="status">
          {n ? `${n}개 찾았어요` : `"${q}" 결과 없음`}
        </p>
      )}
      {shown.map((g) => (
        <section key={g.id} className="ui-sheet help-group" id={g.id} aria-labelledby={`${g.id}-h`}>
          <div className="ui-sheet-head">
            <h2 id={`${g.id}-h`}>
              {g.name}
              <span className="ui-num">{g.items.length}</span>
            </h2>
          </div>
          <ul className="ui-list">
            {g.items.map((it) => (
              <li key={it.id} id={it.id}>
                <details className="acc-fold" open={!!k || hash === it.id}>
                  <summary>
                    <span>{it.q}</span>
                  </summary>
                  <p className="acc-warn">
                    {it.a} <a href={`#${it.id}`} className="ui-meta" aria-label={`"${it.q}" 링크`}>링크</a>
                  </p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
