"use client";

import { useState } from "react";
import { Mic, Volume2 } from "lucide-react";
import { toast } from "@/components/Toast";
import { isDemoReply } from "@/components/Demo";
import { checkAnswer, STEP_NAME, type TailChain, type TailCheck, type TailStep } from "@/lib/drillChain";
import { speak, useVoice } from "@/lib/useVoice";
import { saveTail } from "@/app/interview/actions";

type Last = { sid: string; step: TailStep; answer: string; grounded: number; hits: string };
type Done = { answer: string; grounded: boolean; hits: string[] };

/** 꼬리 질문: 내가 쓴 문장 하나를 고르면 질문 넷을 차례로 묻는다 */
export default function DrillTail({ chains, last }: { chains: TailChain[]; last: Last[] }) {
  const [done, setDone] = useState<Record<string, Done>>(() =>
    Object.fromEntries(last.map((l) => [`${l.sid}|${l.step}`, { answer: l.answer, grounded: !!l.grounded, hits: l.hits ? l.hits.split(",") : [] }])),
  );
  const [open, setOpen] = useState<string | null>(null);
  const key = (c: TailChain, s: TailStep) => `${c.sid}|${s}`;
  const count = (c: TailChain) => c.asks.filter((a) => done[key(c, a.step)]).length;
  const grounded = Object.values(done).filter((d) => d.grounded).length;

  if (!chains.length) return <p className="ui-sheet ui-empty">보고서에 직접 쓴 문장이 생기면 꼬리 질문이 나와요</p>;

  const groups = [...new Set(chains.map((c) => c.docId))].map((id) => chains.filter((c) => c.docId === id));
  return (
    <>
      <section className="ui-sheet iv-card">
        <p className="iv-stats">
          <span>
            내 문장 <b>{chains.length}개</b>
          </span>
          <span>
            답한 꼬리 <b>{Object.keys(done).length}</b>
          </span>
          <span>
            내 보고서로 답함 <b>{grounded}</b>
          </span>
        </p>
        {open ? (
          <Chain
            key={open}
            c={chains.find((c) => c.sid === open)!}
            done={done}
            put={(k, d) => setDone((x) => ({ ...x, [k]: d }))}
            close={() => setOpen(null)}
          />
        ) : (
          <div className="iv-row">
            <button type="button" className="btn-primary" onClick={() => setOpen((chains.find((c) => count(c) < 4) ?? chains[0]).sid)}>
              꼬리 질문 시작
            </button>
          </div>
        )}
      </section>
      {groups.map((g) => (
        <section key={g[0].docId} className="ui-sheet iv-group" data-tail-doc={g[0].docId}>
          <h2>
            {g[0].title}
            <span className="ui-num">{g.length}</span>
          </h2>
          <ul className="ui-list">
            {g.map((c) => (
              <li key={c.sid}>
                <button type="button" className="ui-row" data-sid={c.sid} onClick={() => (setOpen(c.sid), window.scrollTo({ top: 0, behavior: "smooth" }))}>
                  <span className="ui-row-main">
                    <span className="ui-row-title">{c.line}</span>
                  </span>
                  <span className={`iv-mark ${count(c) === 4 ? "is-ok" : ""}`}>{count(c)} / 4</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/** 문장 하나의 꼬리 질문 넷. 답하면 내 보고서의 말이 들어 있는지 바로 보여 주고 다음으로 */
function Chain({ c, done, put, close }: { c: TailChain; done: Record<string, Done>; put: (k: string, d: Done) => void; close: () => void }) {
  const first = Math.max(0, c.asks.findIndex((a) => !done[`${c.sid}|${a.step}`]));
  const [i, setI] = useState(first);
  const [text, setText] = useState("");
  const [spoke, setSpoke] = useState(false);
  const [begin, setBegin] = useState(() => Date.now());
  const [result, setResult] = useState<TailCheck | null>(null);
  const voice = useVoice(text, (s) => (setText(s.slice(0, 2000)), setSpoke(true)));
  const a = c.asks[i];
  const k = `${c.sid}|${a.step}`;

  async function submit() {
    const answer = text.trim();
    if (!answer) return;
    voice.stop();
    const local = checkAnswer(answer, c.words);
    setResult(local);
    const got = await saveTail({ sid: c.sid, step: a.step, answer, seconds: Math.round((Date.now() - begin) / 1000), voice: spoke }).catch(() => null);
    const r = isDemoReply(got) ? null : got; // 둘러보기: 저장 안 함 (위에 한 줄 알림)
    if (!r && !got) toast("답을 저장하지 못했어요", "error");
    const v = r ?? local;
    setResult(v);
    put(k, { answer, grounded: v.grounded, hits: v.hits });
  }
  function next() {
    voice.again();
    setResult(null);
    setText("");
    setSpoke(false);
    setBegin(Date.now());
    if (i + 1 >= c.asks.length) {
      toast("꼬리 질문 넷에 다 답했어요");
      close();
    } else setI(i + 1);
  }
  const prev = done[k];
  return (
    <div className="iv-now dt-now" data-step={a.step}>
      <p className="iv-top">
        <span>
          {i + 1} / {c.asks.length} {STEP_NAME[a.step]}
        </span>
      </p>
      <blockquote className="dt-line">{c.line}</blockquote>
      <div className="iv-q">
        <h2>{a.q}</h2>
        <button type="button" className="btn btn-sm" aria-label="질문 소리 내어 읽기" onClick={() => speak(a.q)}>
          <Volume2 size={18} aria-hidden />
        </button>
      </div>
      <p className="ui-meta">{a.why}</p>
      <textarea
        aria-label="꼬리 질문 답"
        rows={4}
        value={text}
        readOnly={voice.on || !!result}
        onChange={(e) => setText(e.target.value.slice(0, 2000))}
        placeholder={voice.can ? "말하거나 적어서 답하기" : "말하듯이 적어서 답하기"}
      />
      {voice.error && <p role="alert">{voice.error}</p>}
      {result ? (
        <p className={`dt-verdict ${result.grounded ? "is-ok" : "is-off"}`} role="status">
          <b>{result.grounded ? "내 보고서로 답함" : "보고서에 없는 말"}</b>
          {result.grounded ? <span>{result.hits.join(", ")}</span> : c.words.length > 0 && <span>보고서에 있는 말: {c.words.slice(0, 4).join(", ")}</span>}
        </p>
      ) : (
        prev && <p className="ui-meta">지난번 답: {prev.answer}</p>
      )}
      <div className="iv-row">
        {!result && voice.can && (
          <button type="button" aria-pressed={voice.on} onClick={voice.toggle}>
            <Mic size={18} aria-hidden /> {voice.on ? "듣고 있어요" : "말로 답하기"}
          </button>
        )}
        {result ? (
          <>
            <button type="button" className="btn-primary" onClick={next}>
              {i + 1 >= c.asks.length ? "끝내기" : "다음 꼬리"}
            </button>
            <button type="button" onClick={() => (setResult(null), setBegin(Date.now()))}>
              다시 답하기
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn-primary" disabled={!text.trim()} onClick={submit}>
              답하기
            </button>
            <button type="button" onClick={next}>
              건너뛰기
            </button>
          </>
        )}
        <button type="button" className="btn-sm" onClick={() => (voice.stop(), close())}>
          그만하기
        </button>
      </div>
    </div>
  );
}
