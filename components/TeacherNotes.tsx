"use client";

import { useEffect, useMemo, useState } from "react";
import { countText, checkRecord } from "@/lib/neis";
import { draftNote, type NoteFacts } from "@/lib/teacherDraft";
import { toast } from "./Toast";

const LIMITS = [300, 500, 700, 1000];

/** 학생마다 관찰 기록 초안. 고친 글은 이 기기(localStorage)에 남는다 */
export default function TeacherNotes({ classId, className, facts }: { classId: number; className: string; facts: NoteFacts[] }) {
  const [limit, setLimit] = useState(500);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const key = (id: number) => `tch-note:${classId}:${id}`;
  useEffect(() => {
    const got: Record<number, string> = {};
    for (const f of facts) {
      const v = localStorage.getItem(key(f.id));
      if (v !== null) got[f.id] = v;
    }
    setEdits(got);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);
  const drafts = useMemo(() => new Map(facts.map((f) => [f.id, draftNote(f, limit)])), [facts, limit]);
  const textOf = (id: number) => edits[id] ?? drafts.get(id) ?? "";
  const put = (id: number, v: string | null) => {
    setEdits((e) => {
      const n = { ...e };
      if (v === null) delete n[id];
      else n[id] = v;
      return n;
    });
    if (v === null) localStorage.removeItem(key(id));
    else localStorage.setItem(key(id), v);
  };
  const saveAll = () => {
    const body = facts.map((f) => `${f.team} ${f.name}\n${textOf(f.id) || "(쓴 글이 없어요)"}\n`).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`[초안] ${className} 세특\n\n${body}`], { type: "text/plain;charset=utf-8" }));
    a.download = `${className} 세특 초안.txt`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <>
      <div className="ui-sheet tch-bar">
        <label className="row">
          길이
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} aria-label="초안 길이">
            {LIMITS.map((n) => (
              <option key={n} value={n}>
                {n}자
              </option>
            ))}
          </select>
        </label>
        <span className="ui-meta">학생 {facts.length}명</span>
        <button type="button" className="btn-sm" onClick={saveAll}>
          모두 .txt로 받기
        </button>
      </div>
      {facts.map((f) => {
        const text = textOf(f.id);
        const n = countText(text);
        const flags = checkRecord(text);
        const edited = f.id in edits;
        return (
          <section key={f.id} className="ui-sheet tch-note" data-student={f.name}>
            <div className="ui-sheet-head">
              <h2>
                {f.name} <span className="ui-meta">{f.team}</span>
              </h2>
              <span className="ui-pill is-hl">초안</span>
              {edited && <span className="ui-pill">고친 글</span>}
            </div>
            {f.docs.length === 0 && !text ? (
              <p className="ui-empty cls-empty">쓴 글이 없어요</p>
            ) : (
              <>
                <textarea aria-label={`${f.name} 관찰 기록`} value={text} rows={7} onChange={(e) => put(f.id, e.target.value)} />
                <div className="tch-note-foot">
                  <span className={n.chars > limit ? "ui-meta is-over" : "ui-meta"}>
                    {n.chars}/{limit}자, {n.bytes.toLocaleString()}/{(limit * 3).toLocaleString()}바이트
                  </span>
                  {flags.length > 0 && <span className="ui-pill is-red" data-tip={[...new Set(flags.map((x) => `${x.text}: ${x.why}`))].join("\n")}>기재 주의 {flags.length}</span>}
                  <span className="grow" />
                  {edited && (
                    <button type="button" className="btn-sm" onClick={() => put(f.id, null)}>
                      초안으로 되돌리기
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-sm"
                    onClick={() => navigator.clipboard.writeText(text).then(() => toast("복사했어요"), () => toast("복사하지 못했어요", "error"))}
                  >
                    복사
                  </button>
                </div>
                {f.docs.length > 0 && <p className="ui-meta tch-from">{f.docs.map((d) => d.title).join(", ")}에서 고름</p>}
              </>
            )}
          </section>
        );
      })}
    </>
  );
}
