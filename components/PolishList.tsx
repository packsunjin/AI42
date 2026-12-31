"use client";

import { useEffect, useState } from "react";
import { BLANK, KIND_NAME, type Kind, type Stage, type Weak } from "@/lib/polishRules";
import { toast } from "./Toast";

type Data = { weak: Weak[]; total: number; stages: Stage[] };

const TABS: ["all" | Kind, string][] = [["all", "전체"], ...(Object.entries(KIND_NAME) as [Kind, string][])];

/** 약한 문장마다: 까닭, 고친 틀(고칠 수 있음), 넣기, 그대로 두기 */
export default function PolishList({ docId, start, readOnly }: { docId: number; start: Data; readOnly: boolean }) {
  const [data, setData] = useState(start);
  const [tab, setTab] = useState<"all" | Kind>("all");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [skip, setSkip] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const key = `polish-skip-${docId}`;

  useEffect(() => {
    try {
      setSkip(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {}
  }, [key]);

  const keep = (text: string) => {
    const next = [...skip, text].slice(-200);
    setSkip(next);
    localStorage.setItem(key, JSON.stringify(next));
  };

  const put = async (w: Weak, force = false): Promise<void> => {
    const next = (draft[w.id] ?? w.frame).trim();
    if (next.includes(BLANK)) return toast(`${BLANK} 자리를 채워 주세요.`, "error");
    setBusy(w.id);
    const r = await fetch(`/api/docs/${docId}/polish`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ find: w.find, next, force }),
    }).catch(() => null);
    setBusy("");
    const j = await r?.json().catch(() => null);
    if (r?.status === 409 && j?.claimed && !force) {
      if (confirm(j.error)) return put(w, true);
      return;
    }
    if (!r?.ok) return toast(j?.error ?? "넣지 못했어요.", "error");
    setData(j);
    toast("보고서에 넣었어요");
  };

  const open = data.weak.filter((w) => !skip.includes(w.text));
  const shown = open.filter((w) => tab === "all" || w.kinds.includes(tab));
  const good = data.total - open.length;

  return (
    <>
      <section className="ui-sheet">
        <div className="ui-sheet-head">
          <h2>세특 흐름</h2>
          <span className="ui-meta">
            문장 {data.total}개 중 {good}개 괜찮아요
          </span>
        </div>
        <ul className="polish-stages">
          {data.stages.map((s) => (
            <li key={s.name}>
              <span className={`ui-pill ${s.ok ? "is-ok" : "is-red"}`}>{s.name}</span> {s.ok ? "있어요" : "없어요"}
            </li>
          ))}
        </ul>
      </section>
      <section className="ui-sheet">
        <nav className="ui-tabs" role="tablist">
          {TABS.map(([k, name]) => {
            const n = k === "all" ? open.length : open.filter((w) => w.kinds.includes(k)).length;
            return (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
                {name} {n}
              </button>
            );
          })}
        </nav>
        {shown.length === 0 ? (
          <p className="ui-empty">{data.total ? "고칠 문장이 없어요." : "아직 문장이 없어요."}</p>
        ) : (
          <ol className="ui-list polish-list">
            {shown.map((w, i) => {
              const v = draft[w.id] ?? w.frame;
              const blanks = v.split(BLANK).length - 1;
              return (
                <li key={w.id} className="polish-item">
                  {w.head && w.head !== shown[i - 1]?.head && <div className="ui-meta">{w.head}</div>}
                  <p className="polish-old">{w.find}</p>
                  <div className="polish-why">
                    {w.kinds.map((k, j) => (
                      <span key={k}>
                        <span className="ui-pill">{KIND_NAME[k]}</span> {w.why[j]}
                      </span>
                    ))}
                  </div>
                  {!readOnly && (
                    <>
                      <textarea
                        aria-label="고친 문장"
                        value={v}
                        rows={Math.min(6, Math.ceil(v.length / 40) + 1)}
                        onChange={(e) => setDraft({ ...draft, [w.id]: e.target.value })}
                      />
                      <div className="polish-do">
                        <span className="ui-meta">{blanks ? `채울 곳 ${blanks}` : `${v.trim().length}자`}</span>
                        <button type="button" className="btn-sm btn-ghost" onClick={() => keep(w.text)}>
                          그대로 두기
                        </button>
                        <button type="button" className="btn btn-sm btn-primary" disabled={busy === w.id || v.trim() === w.find} onClick={() => put(w)}>
                          보고서에 넣기
                        </button>
                      </div>
                    </>
                  )}
                  {readOnly && <p className="polish-new">{w.frame}</p>}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </>
  );
}
