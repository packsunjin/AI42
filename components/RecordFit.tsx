"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { checkRecord, countText } from "@/lib/neis";
import { KIND_NAME, LIMITS, fitRecord, type Piece } from "@/lib/recordFit";
import type { FitSubject } from "@/lib/recordFitData";
import { toast } from "./Toast";

type Saved = { order: string[]; on: string[]; limit: number; ham: boolean };

/** 과목 하나: 조각을 고르고 차례를 바꾸면, 한도에 맞춘 세특 초안이 바로 나온다. 고른 것은 이 기기에 남는다 */
export default function RecordFit({ subjects, career }: { subjects: FitSubject[]; career: string }) {
  const [name, setName] = useState(subjects[0]?.name ?? "");
  const [edited, setEdited] = useState<Record<string, string>>({}); // 활동 요약에서 고친 글 (이 기기)
  const subject = subjects.find((s) => s.name === name) ?? subjects[0];
  const key = `recordfit:${subject?.name}`;
  const start = (s: FitSubject | undefined): Saved => ({ order: s?.pieces.map((p) => p.id) ?? [], on: s?.pieces.filter((p) => p.on).map((p) => p.id) ?? [], limit: 1500, ham: true });
  const [st, setSt] = useState<Saved>(() => start(subject));

  useEffect(() => {
    const e: Record<string, string> = {};
    for (const s of subjects)
      for (const p of s.pieces)
        if (p.docId && p.slot)
          try {
            const v = JSON.parse(localStorage.getItem(`summary:${p.docId}`) ?? "null")?.v?.[p.slot];
            if (typeof v === "string") e[p.id] = v;
          } catch {}
    setEdited(e);
  }, [subjects]);
  useEffect(() => {
    let s = start(subject);
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null") as Saved | null;
      if (saved?.order) {
        const ids = new Set(s.order);
        const order = [...saved.order.filter((id) => ids.has(id)), ...s.order.filter((id) => !saved.order.includes(id))];
        s = { order, on: saved.on.filter((id) => ids.has(id)), limit: LIMITS.includes(saved.limit) ? saved.limit : 1500, ham: saved.ham !== false };
      }
    } catch {}
    setSt(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const put = (next: Saved) => {
    setSt(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  };

  const byId = new Map((subject?.pieces ?? []).map((p) => [p.id, { ...p, text: (edited[p.id] ?? p.text).trim() }] as const));
  const list = st.order.map((id) => byId.get(id)).filter((p): p is Piece => !!p && !!p.text);
  const picked = list.filter((p) => st.on.includes(p.id));
  const res = useMemo(() => fitRecord(picked, st.limit, { ham: st.ham, career }), [picked.map((p) => p.id + p.text).join("|"), st.limit, st.ham, career]); // eslint-disable-line react-hooks/exhaustive-deps
  const flags = checkRecord(res.text);
  const empty = [...new Map((subject?.pieces ?? []).filter((p) => p.slot && !(edited[p.id] ?? p.text).trim()).map((p) => [p.docId!, p.source])).entries()];

  if (!subject) return <p className="ui-sheet ui-empty">쓴 보고서가 없어요</p>;
  const move = (id: string, d: -1 | 1) => {
    const o = [...st.order];
    // 보이는 조각끼리 자리를 바꾼다
    const vis = list.map((p) => p.id);
    const j = vis.indexOf(id) + d;
    if (j < 0 || j >= vis.length) return;
    const a = o.indexOf(id);
    const b = o.indexOf(vis[j]);
    [o[a], o[b]] = [o[b], o[a]];
    put({ ...st, order: o });
  };
  const toggle = (id: string) => put({ ...st, on: st.on.includes(id) ? st.on.filter((x) => x !== id) : [...st.on, id] });
  const left = st.limit - res.bytes;

  return (
    <div className="fit">
      <section className="ui-sheet fit-top">
        <label>
          과목{" "}
          <select aria-label="과목" value={subject.name} onChange={(e) => setName(e.target.value)}>
            {subjects.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <span className="fit-limits" role="group" aria-label="바이트 한도">
          {LIMITS.map((l) => (
            <button key={l} type="button" className="btn-sm" aria-pressed={st.limit === l} onClick={() => put({ ...st, limit: l })}>
              {l}바이트
            </button>
          ))}
        </span>
        <label className="fit-ham">
          <span className="tap-box"><input type="checkbox" checked={st.ham} onChange={(e) => put({ ...st, ham: e.target.checked })} /></span> 말끝 &apos;~함&apos;으로
        </label>
      </section>

      <section className="ui-sheet">
        <h2 className="fit-h">
          조각 {picked.length}/{list.length}
        </h2>
        <ol className="fit-list">
          {list.map((p, i) => {
            const on = st.on.includes(p.id);
            return (
              <li key={p.id} className="fit-piece" data-on={on || undefined} data-id={p.id}>
                <label className="fit-pick">
                  <span className="tap-box"><input type="checkbox" checked={on} onChange={() => toggle(p.id)} aria-label={`${KIND_NAME[p.kind]} ${p.source}`} /></span>
                  <span>
                    <span className="who-chip">{KIND_NAME[p.kind]}</span> <span className="ui-meta">{p.source}</span>
                    <span className="fit-text">{p.text}</span>
                  </span>
                </label>
                <span className="fit-move">
                  <button type="button" className="btn-sm" aria-label="위로" disabled={i === 0} onClick={() => move(p.id, -1)}>
                    <ArrowUp size={16} aria-hidden />
                  </button>
                  <button type="button" className="btn-sm" aria-label="아래로" disabled={i === list.length - 1} onClick={() => move(p.id, 1)}>
                    <ArrowDown size={16} aria-hidden />
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
        {empty.length > 0 && (
          <p className="fit-fill">
            빈 칸 채우기:{" "}
            {empty.map(([id, title], k) => (
              <span key={id}>
                {k > 0 && ", "}
                <Link href={`/me/summary/${id}`}>{title}</Link>
              </span>
            ))}
          </p>
        )}
      </section>

      <section className="ui-sheet fit-out" aria-label="세특 초안">
        <h2 className="fit-h">
          {subject.name} 세특 초안{" "}
          <output className="fit-count" data-over={res.over || undefined} aria-label="바이트">
            {res.bytes}/{st.limit}바이트
          </output>
        </h2>
        <p className="fit-draft">{res.text || "조각을 골라요"}</p>
        <p className="ui-meta">
          {countText(res.text).chars}자{left >= 0 ? `, ${left}바이트 남음` : ""}
          {res.raw > st.limit ? `, 원래 ${res.raw}바이트` : ""}
        </p>
        {flags.length > 0 && (
          <ul className="fit-flags">
            {flags.map((f, k) => (
              <li key={k}>
                <b>{f.text}</b> {f.why}
              </li>
            ))}
          </ul>
        )}
        {res.cut.length > 0 && (
          <details className="fit-cut">
            <summary>뺀 말 {res.cut.length}곳</summary>
            <ul>
              {res.cut.map((c, k) => (
                <li key={k}>{c}</li>
              ))}
            </ul>
          </details>
        )}
        <p>
          <button
            type="button"
            className="btn"
            disabled={!res.text}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(res.text);
                toast("복사했어요");
              } catch {
                toast("복사하지 못했어요", "error");
              }
            }}
          >
            복사
          </button>{" "}
          <button type="button" className="btn-sm" onClick={() => (localStorage.removeItem(key), setSt(start(subject)))}>
            처음대로
          </button>
        </p>
      </section>
    </div>
  );
}
