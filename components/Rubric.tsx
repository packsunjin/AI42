"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ClipboardCheck, Circle, CircleAlert } from "lucide-react";
import HeadIcon from "./HeadIcon";
import { markRubric, parseRubric } from "@/lib/rubric";
import { saveRubric, setDue } from "@/app/actions";

/*
 * 채점 기준. 선생님이 준 안내문이나 채점 기준표를 붙여 넣으면 기준마다 됐는지 보여 준다 (lib/rubric.ts).
 * 글에 없는 내용은 빈 곳 찾기가 묻는다. 잴 수 없는 기준은 직접 "됐어요"를 누른다 (이 기기에만 남는다).
 */
export default function Rubric({ docId, text, rubric, setRubric, due, spell, asks, onAsk, open = false }: {
  docId: number;
  text: string;
  rubric: string;
  setRubric: (s: string) => void;
  due: string | null; // 문서에 정한 내는 날
  spell: number; // 내기 전 점검에서 찾은 맞춤법 수. 모르면 -1
  asks: number; // 빈 곳 중에 기준표에서 나온 것
  onAsk: () => void; // 빈 곳 질문 열기
  open?: boolean; // 비어 있을 때 붙여 넣는 칸부터 보이기 (수행평가)
}) {
  const store = `geuljari-rubric:${docId}`;
  const [edit, setEdit] = useState(open);
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [self, setSelf] = useState<string[]>([]);
  useEffect(() => {
    try {
      setSelf(JSON.parse(localStorage.getItem(store) ?? "[]"));
    } catch {}
  }, [store]);
  const r = useMemo(() => parseRubric(rubric), [rubric]);
  const marks = useMemo(() => markRubric(r, text, spell), [r, text, spell]);
  const found = useMemo(() => (draft ? parseRubric(draft).items.length : 0), [draft]);
  const ok = (m: (typeof marks)[number]) => m.state === "done" || (m.state === "self" && self.includes(m.text));
  const done = marks.filter(ok).length;
  const day = r.due ? r.due.split("-").slice(1).map(Number) : [];

  async function save(next: string) {
    setBusy(true);
    const err = await saveRubric(docId, next).catch(() => "저장하지 못했어요. 인터넷을 확인해 주세요.");
    setBusy(false);
    if (err) return setMsg(err);
    setRubric(next.trim());
    setEdit(false);
    setMsg(next.trim() ? `기준 ${parseRubric(next).items.length}개를 넣었어요.` : "기준표를 지웠어요.");
  }
  function tick(t: string) {
    const next = self.includes(t) ? self.filter((x) => x !== t) : [...self, t];
    setSelf(next);
    localStorage.setItem(store, JSON.stringify(next));
  }
  async function dueSet() {
    const f = new FormData();
    f.set("day", r.due!);
    const res = await setDue(docId, undefined, f);
    setMsg(res?.error ?? "내는 날을 정했어요.");
  }

  return (
    <section className="card rubric" id="rubric">
      <h2><HeadIcon icon={ClipboardCheck} color="#9db4ff" />채점 기준{r.items.length ? ` ${done}/${r.items.length}` : ""}</h2>
      {!r.items.length && !edit ? (
        <>
          <small>선생님이 준 안내문이나 채점 기준표를 붙여 넣으면 기준마다 됐는지 봐 줘요.</small>
          <button type="button" className="btn-sm" onClick={() => setEdit(true)}>기준표 붙여 넣기</button>
        </>
      ) : !r.items.length || edit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(draft);
          }}
        >
          <small>선생님이 준 수행평가 안내문이나 채점 기준표를 붙여 넣으면 기준마다 됐는지 봐 줘요. 글에 없는 건 빈 곳에서 물어봐요.</small>
          <textarea
            aria-label="채점 기준표"
            rows={5}
            maxLength={6000}
            value={draft}
            placeholder={"예:\n1. 탐구 동기가 분명한가 (5점)\n2. 출처를 2개 이상 밝혔는가\n3. 분량 1,500자 이상"}
            onChange={(e) => setDraft(e.target.value)}
          />
          {draft.trim() && <small>{found ? `기준 ${found}개를 찾았어요.` : "기준을 못 찾았어요. 한 줄에 기준 하나씩 붙여 넣어 주세요."}</small>}
          <div className="row">
            <button type="submit" className="btn-sm btn-primary" disabled={busy || !found}>넣기</button>
            <button type="button" className="btn-sm btn-ghost" onClick={() => setEdit(false)}>그만두기</button>
          </div>
        </form>
      ) : (
        <>
          <div className="gap-list">
            {marks.map((m) => (
              <div key={m.text} className={`gap rubric-${ok(m) ? "done" : m.state}`}>
                <b>
                  {ok(m) ? <Check size={16} aria-label="됐어요" /> : m.state === "todo" ? <CircleAlert size={16} aria-label="아직" /> : <Circle size={16} aria-label="직접 확인" />}{" "}
                  {m.text}{m.points ? ` (${m.points}점)` : ""}
                </b>
                {m.notes.map((n) => <small key={n}>{n}</small>)}
                {m.state === "self" && (
                  <label className="tick">
                    <input type="checkbox" checked={self.includes(m.text)} onChange={() => tick(m.text)} /> 직접 확인했어요
                  </label>
                )}
              </div>
            ))}
          </div>
          <div className="row gap-foot">
            {asks > 0 && <button type="button" className="btn-sm btn-primary" onClick={onAsk}>빠진 것 {asks}개 답하기</button>}
            {r.due && r.due !== due && <button type="button" className="btn-sm" onClick={dueSet}>내는 날 {day[0]}월 {day[1]}일로 정하기</button>}
            <button type="button" className="btn-sm btn-ghost" onClick={() => (setDraft(rubric), setEdit(true))}>기준표 고치기</button>
            <button type="button" className="btn-sm btn-ghost" disabled={busy} onClick={() => save("")}>지우기</button>
          </div>
        </>
      )}
      {msg && <small role="status">{msg}</small>}
    </section>
  );
}
