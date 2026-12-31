"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { Mic, Star, Volume2 } from "lucide-react";
import AskSky from "./AskSky";
import CopyButton from "./CopyButton";
import HideList, { useHidden } from "./HideList";
import OutputBar from "./OutputBar";
import type { Drill } from "@/lib/drills";
import { fitJosa } from "@/lib/josa";
import { COVER, paperOf } from "@/lib/paper";
import { teacherOf } from "@/lib/request";
import { useDocText } from "@/lib/useDocText";
import { sayTime, useSeconds } from "@/lib/useShow";
import { speak, useVoice } from "@/lib/useVoice";
import { asksOf, lookAt, writerOf, type Ask } from "@/lib/viva";

type Said = { answer: string; seconds: number };
const REAL = 5; // "실전처럼"에서 묻는 수
const SHOW = ["전체", "아직 못 한 것", "내가 안 쓴 부분"];

/** 질문 연습: 글에서 뽑은 질문에 말로 답하고, 글에 쓴 것과 견준다. 점수는 없다 */
export default function Practice({ docId, teamId, title, kind, state, me, people, runs, start, counts: saved, readOnly, schools = [] }: {
  docId: number;
  teamId: number;
  title: string;
  kind: string;
  state: string;
  me: number;
  people: Record<number, string>; // 학생들 이름
  schools?: string[]; // 우리 학교 이름: 다른 AI에 보낼 때 [학교]로 가린다
  runs: { text: string; userId: number | null }[]; // 누가 쓴 글인지
  start: Drill[];
  counts: Record<number, number>;
  readOnly: boolean;
}) {
  const text = useDeferredValue(useDocText(docId, teamId, state));
  const team = Object.keys(people).length > 1;
  const asks = useMemo(() => asksOf(paperOf(text ?? "", { kind, title, cover: { ...COVER, ai: false }, ai: "" }), { kind, team }), [text, kind, title, team]);
  // 다른 AI에 보낼 부탁글은 이름과 학번을 가린다 (lib/hide.ts)
  const hid = useHidden([title, text ?? "", ...asks.map((a) => a.q)], [...Object.values(people), ...schools.map((school) => ({ school }))]);
  const [hTitle, hText, ...hAsks] = hid.parts;
  const [done, setDone] = useState<Record<string, Drill>>(() => Object.fromEntries(start.map((d) => [d.qid, d])));
  const [counts, setCounts] = useState(saved);
  const [pick, setPick] = useState(""); // 고른 질문
  const [said, setSaid] = useState<Said | null>(null); // 방금 한 답
  const [real, setReal] = useState<{ asks: Ask[]; said: Said[] } | null>(null);
  const [show, setShow] = useState(SHOW[0]);
  const [msg, setMsg] = useState("");
  const top = useRef<HTMLDivElement>(null);

  const can = (a: Ask) => !!done[a.id]?.ok;
  const now = asks.find((a) => a.id === pick) ?? asks.find((a) => !can(a)) ?? asks[0];
  /** 내가 쓰지 않은 부분이면 누가 썼는지. 선생님은 아무에게나 묻는다 */
  const writer = (a: Ask) => {
    const w = a.id === "한마디" ? undefined : writerOf(runs, a.quote);
    return w === undefined || w === me ? "" : w === null ? "AI 제안이나 가져온 글" : people[w] ? `${people[w]}${fitJosa(people[w], "이")} 쓴 부분` : "모둠원이 쓴 부분";
  };

  function choose(id: string) {
    setPick(id);
    setSaid(null);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function save(a: Ask, x: Said, ok: boolean) {
    setDone((d) => ({ ...d, [a.id]: { qid: a.id, answer: x.answer, ok: ok ? 1 : 0, seconds: x.seconds, tries: (d[a.id]?.tries ?? 0) + 1 } }));
    const res = await fetch(`/api/docs/${docId}/drills`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ qid: a.id, question: a.q, ...x, ok }) }).catch(() => null);
    if (!res?.ok) return setMsg("연습 기록을 저장하지 못했어요. 인터넷을 확인해 주세요.");
    setCounts((await res.json()).counts);
    setMsg("");
  }
  function next(ok: boolean) {
    if (said!.answer) void save(now, said!, ok);
    const i = asks.indexOf(now);
    const to = [...asks.slice(i + 1), ...asks.slice(0, i)].find((a) => !can(a));
    setPick(to?.id ?? now.id);
    setSaid(null);
  }
  /** 한마디 설명부터 다섯 개를 이어서. 아직 못 하는 것이 먼저 나온다 */
  function begin() {
    const rest = asks.slice(1).map((a) => ({ a, n: Math.random() + (can(a) ? 1 : 0) })).sort((x, y) => x.n - y.n).slice(0, REAL - 1).map((x) => x.a);
    const list = asks.filter((a, i) => !i || rest.includes(a));
    setReal({ asks: list, said: [] });
    speak(list[0].q);
  }

  const bar = (
    <OutputBar back={`/docs/${docId}`} backLabel={title} title="질문 연습">
      {!readOnly && asks.length > 0 && (
        <button type="button" className="ask-real" onClick={begin} disabled={!!real}>
          실전처럼 {Math.min(REAL, asks.length)}개
        </button>
      )}
    </OutputBar>
  );
  if (text === null || !asks.length)
    return (
      <>
        {bar}
        <div className="ui-page is-narrow">
          {text === null ? (
            <p className="ui-empty">글을 여는 중…</p>
          ) : (
            <section className="ui-sheet ui-empty">
              <p>아직 물어볼 만한 글이 없어요.</p>
              <Link href={`/docs/${docId}`} className="btn btn-primary">
                보고서로 가기
              </Link>
            </section>
          )}
        </div>
      </>
    );

  const card = real ? (
    <section className="ui-sheet ask">
      {real.asks[real.said.length] ? (
        <>
          <p className="ask-from">
            {real.said.length + 1} / {real.asks.length}
          </p>
          <Question q={real.asks[real.said.length].q} />
          <Answer
            key={real.said.length}
            send={(x) => {
              const q = real.asks[real.said.length + 1]?.q;
              setReal({ ...real, said: [...real.said, x] });
              if (q) speak(q);
            }}
          />
          <button type="button" className="btn btn-sm" onClick={() => setReal(null)}>
            그만하기
          </button>
        </>
      ) : (
        <>
          <h2>{sayTime(real.said.reduce((n, x) => n + x.seconds, 0))} 동안 답했어요</h2>
          {real.asks.map((a, i) => (
            <div key={a.id} className="ask-one">
              <h3>{a.q}</h3>
              <Feedback ask={a} said={real.said[i]} whole={text} docId={docId} />
              <label className="tick">
                <input type="checkbox" checked={can(a)} onChange={(e) => save(a, real.said[i], e.target.checked)} /> 이제 말할 수 있어요
              </label>
            </div>
          ))}
          <button type="button" className="btn-primary" onClick={() => setReal(null)}>
            질문 목록으로
          </button>
        </>
      )}
    </section>
  ) : (
    <section className="ui-sheet ask">
      <p className="ask-from">
        {now.from || "글에 없는 것"} {writer(now) && <em>{writer(now)}</em>}
      </p>
      <Question q={now.q} />
      <p className="ui-meta">{now.why}</p>
      {readOnly ? (
        <Quote ask={now} />
      ) : said ? (
        <>
          <Feedback ask={now} said={said} whole={text} docId={docId} />
          <div className="row">
            {said.answer && (
              <button type="button" className="btn-primary" onClick={() => next(true)}>
                이제 말할 수 있어요
              </button>
            )}
            <button type="button" className={said.answer ? "" : "btn-primary"} onClick={() => setSaid(null)}>
              다시 말해 보기
            </button>
            <button type="button" onClick={() => next(false)}>
              나중에 다시
            </button>
          </div>
        </>
      ) : (
        <Answer key={now.id} last={done[now.id]?.answer} send={setSaid} />
      )}
    </section>
  );

  const others = asks.some((a) => writer(a));
  const list = asks.filter((a) => (show === SHOW[1] ? !can(a) : show === SHOW[2] ? writer(a) : true));
  const n = asks.filter(can).length;
  return (
    <>
      {bar}
      <div className="ui-page is-wide">
        <div className="ask-page" ref={top}>
          <div className="ask-main">
            {!readOnly && <AskSky n={n} of={asks.length} />}
            {card}
            {msg && <p role="alert">{msg}</p>}
          </div>

          <aside>
            <section className="ui-sheet">
              <div className="ui-sheet-head">
                <h2>
                  질문<span className="ui-num">{asks.length}</span>
                </h2>
                <CopyButton text={asks.map((a, i) => `${i + 1}. ${a.q}`).join("\n")} label="질문 복사" />
              </div>
              {!readOnly && (
                <div className="seg" role="radiogroup" aria-label="보여 줄 질문">
                  {SHOW.filter((s) => s !== SHOW[2] || others).map((s) => (
                    <button key={s} type="button" role="radio" aria-checked={show === s} onClick={() => setShow(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
              <ol className="ask-list">
                {list.map((a) => (
                  <li key={a.id}>
                    <button type="button" aria-current={(!real && a === now) || undefined} onClick={() => (setReal(null), choose(a.id))}>
                      {!readOnly && <Star size={18} className={can(a) ? "on" : ""} aria-label={can(a) ? "말할 수 있음" : "아직"} />}
                      <span>
                        {a.q}
                        {writer(a) && <small>{writer(a)}</small>}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              {!list.length && <p className="ui-empty">없어요.</p>}
            </section>
            {!readOnly && (
              <section className="ui-sheet">
                <div className="ui-sheet-head">
                  <h2>AI와 말로 연습하기</h2>
                  <CopyButton text={teacherOf({ kind, title: hTitle, text: hText, asks: hAsks.map((q) => ({ q })) })} label="부탁글 복사" />
                </div>
                <HideList hides={hid.hides} off={hid.off} flip={hid.flip} />
              </section>
            )}
            {(team || readOnly) && (
              <section className="ui-sheet">
                <div className="ui-sheet-head">
                  <h2>말할 수 있는 질문</h2>
                </div>
                <ul className="ui-list deck-parts">
                  {Object.entries(people).map(([id, name]) => (
                    <li key={id}>
                      <span>{name}</span>
                      <span>{Math.min(asks.length, Number(id) === me ? n : (counts[Number(id)] ?? 0))}개</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </div>
    </>
  );
}

const Question = ({ q }: { q: string }) => (
  <div className="ask-q">
    <h2>{q}</h2>
    <button type="button" className="btn btn-sm" aria-label="질문 소리 내어 읽기" onClick={() => speak(q)}>
      <Volume2 size={18} aria-hidden />
    </button>
  </div>
);

/** 말하거나 적어서 답하기. 답하기 시작한 때부터 시간을 잰다 */
function Answer({ send, last }: { send: (x: Said) => void; last?: string }) {
  const [text, setText] = useState("");
  const [start, setStart] = useState<number | null>(null);
  const seconds = useSeconds(start);
  const write = (s: string) => {
    setText(s.slice(0, 2000));
    setStart((t) => t ?? Date.now());
  };
  const voice = useVoice(text, write);
  const finish = (answer: string) => {
    voice.stop();
    send({ answer, seconds: start ? Math.round((Date.now() - start) / 1000) : 0 });
  };
  return (
    <div className="ask-answer">
      <textarea
        aria-label="답"
        rows={5}
        value={text}
        readOnly={voice.on}
        onChange={(e) => write(e.target.value)}
        placeholder={voice.can ? "말하거나 적어서 답하기" : "말하듯이 적어서 답하기"}
      />
      <div className="row">
        {voice.can && (
          <button type="button" className="ask-mic" aria-pressed={voice.on} onClick={voice.toggle} title="소리는 글로 바뀌고 글만 저장돼요">
            <Mic size={18} aria-hidden /> {voice.on ? "듣고 있어요" : "말로 답하기"}
          </button>
        )}
        <button type="button" className="btn-primary" disabled={!text.trim()} onClick={() => finish(text.trim())}>
          다 말했어요
        </button>
        <button type="button" onClick={() => finish("")}>
          모르겠어요
        </button>
        <span className="ask-time">{start ? sayTime(seconds) : ""}</span>
      </div>
      {voice.error && <p role="alert">{voice.error}</p>}
      {last && <p className="ui-meta">지난번 답: {last}</p>}
    </div>
  );
}

const Quote = ({ ask }: { ask: Ask }) =>
  ask.quote.length ? (
    <blockquote>
      <b>글에는 이렇게 썼어요</b>
      {ask.quote.map((s, i) => (
        <p key={i}>{s}</p>
      ))}
    </blockquote>
  ) : (
    <p>글에는 이 답이 없어요.</p>
  );

/** 글에 쓴 것 가운데 무엇을 말했고 무엇을 빠뜨렸는지 */
function Feedback({ ask, said, whole, docId }: { ask: Ask; said: Said; whole: string; docId: number }) {
  const look = lookAt(ask, said.answer, whole);
  const row = (name: string, words: string[], how = "") =>
    words.length > 0 && (
      <p className={how}>
        <b>{name}</b>
        {words.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </p>
    );
  return (
    <div className="ask-look">
      {said.answer && (
        <p className="ask-mine">
          {said.answer} <small>{sayTime(said.seconds)}</small>
        </p>
      )}
      {row("말한 것", look.said, "on")}
      {row(said.answer ? "빠뜨린 것" : "말하면 좋은 것", look.missed)}
      {row("글에 없는 숫자", look.odd, "odd")}
      <Quote ask={ask} />
      {!ask.quote.length && said.answer && (
        <div className="row">
          <CopyButton text={said.answer} label="내 답 복사" />
          <Link href={`/docs/${docId}`} className="btn btn-sm">
            글에도 넣으러 가기
          </Link>
        </div>
      )}
    </div>
  );
}
