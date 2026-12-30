"use client";

import { useState } from "react";
import { Mic, Volume2 } from "lucide-react";
import { toast } from "@/components/Toast";
import type { IvAnswer, IvGroup, IvMark, IvQ } from "@/lib/interview";
import { clock, useSeconds } from "@/lib/useShow";
import { speak, useVoice } from "@/lib/useVoice";
import { saveInterview } from "./actions";

type Q = IvQ & { group: string };
const LIMITS = [60, 90];
const MARK: Record<IvMark, string> = { "": "아직", ok: "자신 있음", again: "다시 보기" };

export default function Interview({ groups, saved }: { groups: IvGroup[]; saved: IvAnswer[] }) {
  const all: Q[] = groups.flatMap((g) => g.asks.map((a) => ({ ...a, group: g.title })));
  const [answers, setAnswers] = useState<Record<string, IvAnswer>>(() => Object.fromEntries(saved.map((a) => [a.qid, a])));
  const [limit, setLimit] = useState(60);
  const [run, setRun] = useState<{ list: Q[]; i: number } | null>(null);
  const mark = (q: Q): IvMark => answers[q.qid]?.mark ?? "";
  const again = all.filter((q) => mark(q) === "again");
  const ok = all.filter((q) => mark(q) === "ok").length;

  function start(list: Q[], from = 0) {
    if (!list.length) return;
    setRun({ list, i: from });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  /** 아직 자신 없는 것부터 */
  const order = () => [...all.filter((q) => mark(q) !== "ok"), ...all.filter((q) => mark(q) === "ok")];

  async function done(q: Q, answer: string, m: IvMark, seconds: number) {
    if (m || answer) {
      setAnswers((x) => ({ ...x, [q.qid]: { qid: q.qid, answer, mark: m, seconds, tries: (x[q.qid]?.tries ?? 0) + 1, at: "" } }));
      const saved = await saveInterview({ qid: q.qid, question: q.q, answer, mark: m, seconds }).catch(() => false);
      if (!saved) toast("답을 저장하지 못했어요", "error");
    }
    setRun((r) => {
      if (!r) return r;
      if (r.i + 1 >= r.list.length) {
        toast("다 답했어요");
        return null;
      }
      return { ...r, i: r.i + 1 };
    });
  }

  return (
    <>
      <section className="ui-sheet iv-card">
        <p className="iv-stats">
          <span>
            질문 <b>{all.length}개</b>
          </span>
          <span>
            자신 있음 <b>{ok}</b>
          </span>
          <span>
            다시 보기 <b>{again.length}</b>
          </span>
        </p>
        {run ? (
          <Card key={run.list[run.i].qid} q={run.list[run.i]} n={`${run.i + 1} / ${run.list.length}`} limit={limit} last={answers[run.list[run.i].qid]?.answer} done={done} stop={() => setRun(null)} />
        ) : (
          <div className="iv-row">
            <div className="seg" role="radiogroup" aria-label="답하는 시간">
              {LIMITS.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={limit === s} onClick={() => setLimit(s)}>
                  {s}초
                </button>
              ))}
            </div>
            <button type="button" className="btn-primary" onClick={() => start(order())}>
              연습 시작
            </button>
            {again.length > 0 && (
              <button type="button" onClick={() => start(again)}>
                다시 볼 것만 {again.length}개
              </button>
            )}
          </div>
        )}
      </section>

      {again.length > 0 && (
        <section className="ui-sheet iv-group iv-review">
          <h2>다시 볼 것</h2>
          <ul className="ui-list">
            {again.map((q) => (
              <li key={q.qid} className="ui-row">
                <div className="ui-row-main">
                  <span className="ui-row-title">{q.q}</span>
                  <span className="ui-row-meta">{q.group}</span>
                  {answers[q.qid]?.answer && <blockquote>{answers[q.qid].answer}</blockquote>}
                </div>
                <div className="ui-row-end">
                  <button type="button" className="btn-sm" onClick={() => start(again, again.indexOf(q))}>
                    다시 답하기
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {groups.map((g) => {
        const list = all.filter((q) => q.group === g.title);
        return (
          <section key={g.id} className="ui-sheet iv-group" data-group={g.id}>
            <h2>
              {g.title}
              <span className="ui-num">{list.length}</span>
            </h2>
            <p className="ui-row-meta">{g.sub}</p>
            <ul className="ui-list">
              {list.map((q, i) => (
                <li key={q.qid}>
                  <button type="button" className="ui-row" onClick={() => start(list, i)}>
                    <span className="ui-row-main">
                      <span className="ui-row-title">{q.q}</span>
                    </span>
                    <span className={`iv-mark ${mark(q) ? `is-${mark(q)}` : ""}`}>{MARK[mark(q)]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {groups.length === 1 && <p className="ui-sheet ui-empty">보고서를 더 쓰면 보고서마다 나올 질문이 생겨요</p>}
    </>
  );
}

/** 질문 하나. 나오자마자 시간을 잰다. 말하거나 적어서 답한다 */
function Card({ q, n, limit, last, done, stop }: { q: Q; n: string; limit: number; last?: string; done: (q: Q, answer: string, m: IvMark, seconds: number) => void; stop: () => void }) {
  const [text, setText] = useState("");
  const [begin] = useState(() => Date.now());
  const seconds = useSeconds(begin);
  const voice = useVoice(text, (s) => setText(s.slice(0, 2000)));
  const left = limit - seconds;
  const finish = (m: IvMark) => {
    voice.stop();
    done(q, text.trim(), m, Math.round((Date.now() - begin) / 1000));
  };
  return (
    <div className="iv-now" data-qid={q.qid}>
      <p className="iv-top">
        <span>
          {n} {q.group}
        </span>
        <span className="iv-time" data-over={left < 0 || undefined} aria-label="남은 시간">
          {left >= 0 ? clock(left) : `${clock(-left)} 넘음`}
        </span>
      </p>
      <div className="iv-q">
        <h2>{q.q}</h2>
        <button type="button" className="btn btn-sm" aria-label="질문 소리 내어 읽기" onClick={() => speak(q.q)}>
          <Volume2 size={18} aria-hidden />
        </button>
      </div>
      <p className="ui-meta">{q.why}</p>
      <textarea aria-label="답" rows={5} value={text} readOnly={voice.on} onChange={(e) => setText(e.target.value.slice(0, 2000))} placeholder={voice.can ? "말하거나 적어서 답하기" : "말하듯이 적어서 답하기"} />
      {voice.error && <p role="alert">{voice.error}</p>}
      {last && <p className="ui-meta">지난번 답: {last}</p>}
      <div className="iv-row">
        {voice.can && (
          <button type="button" aria-pressed={voice.on} onClick={voice.toggle}>
            <Mic size={18} aria-hidden /> {voice.on ? "듣고 있어요" : "말로 답하기"}
          </button>
        )}
        <button type="button" className="btn-primary" onClick={() => finish("ok")}>
          자신 있음
        </button>
        <button type="button" onClick={() => finish("again")}>
          다시 보기
        </button>
        <button type="button" onClick={() => finish("")}>
          건너뛰기
        </button>
        <button type="button" className="btn-sm" onClick={() => (voice.stop(), stop())}>
          그만하기
        </button>
      </div>
    </div>
  );
}
