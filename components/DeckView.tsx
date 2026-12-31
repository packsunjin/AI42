"use client";

import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Play } from "lucide-react";
import { photoUrl } from "@/lib/blocks";
import OutputBar from "./OutputBar";
import RoomCode from "./RoomCode";
import Show from "./Show";
import SlideView from "./SlideView";
import { secondsOf } from "@/lib/brief";
import { TalkFit, TalkPics } from "./TalkFit";
import { TalkAsk, TalkList, useTalk } from "./TalkQuestions";
import { deckOf, diffDeck, isEdited, MINUTES, TALK_MINUTES, patchDeck, share, syncDeck, type Deck, type Slide, type SlideLook, type SlidePic } from "@/lib/deck";
import { later } from "@/lib/later";
import { paperOf, type Cover } from "@/lib/paper";
import { fileName, saveFile } from "@/lib/saveFile";
import { THEMES } from "@/lib/slideLayout";
import { listen, streamUrl } from "@/lib/stream";
import { useDocText } from "@/lib/useDocText";
import { ME, sayTime, useShow } from "@/lib/useShow";
import { useSlides } from "@/lib/useSlidePics";
import { lazyView } from "./Later";

const TalkPractice = lazyView(() => import("./TalkPractice")); // 녹음하며 연습하기: 누를 때 받는다

const NONE: Deck = { theme: "sky", minutes: 5, slides: [], cut: [] };
const LOOK: [SlideLook, string][] = [["text", "글"], ["steps", "차례"], ["big", "큰 숫자"], ["pic", "그림"], ["refs", "참고 자료"], ["title", "첫 장"], ["end", "끝 장"]];

/** 발표: 문서를 발표 자료와 대본으로. 문서를 고치면 손대지 않은 장은 따라 바뀐다 */
export default function DeckView({ docId, teamId, title, kind, state, start, cover, ai, names, readOnly, made, me }: {
  docId: number;
  teamId: number;
  title: string;
  kind: string;
  state: string;
  start: Deck | null;
  cover: Cover;
  ai: { uses: string[]; own: string[] };
  names: string[];
  readOnly: boolean;
  made: boolean; // 끝 장에 "글자리로 만들었어요"
  me: number;
}) {
  const text = useDeferredValue(useDocText(docId, teamId, state));
  const [deck, setDeck] = useState(start);
  const [pick, setPick] = useState(start?.slides[0]?.id ?? "");
  const [mode, setMode] = useState<"" | "show" | "practice">("");
  const [rec, setRec] = useState(false);
  const [step, setStep] = useState(0); // 연습할 때와 선생님이 볼 때는 이 화면에서만 넘긴다
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const api = `/api/docs/${docId}/deck`;
  const talk = useTalk(docId, teamId);

  const paper = useMemo(() => {
    const lines = [...ai.uses, ...(cover.otherAi.trim() ? [`글자리 밖에서 쓴 AI: ${cover.otherAi.trim()}`] : [])];
    return paperOf(text ?? "", { kind, title, cover: { ...cover, ai: true }, ai: lines.join("\n") });
  }, [text, kind, title, cover, ai]);
  const blank = !paper.sections.some((s) => s.blocks.length);
  const make = useCallback((minutes: number) => deckOf(paper, { kind, minutes, subject: cover.subject, team: cover.team, names }), [paper, kind, cover, names]);
  const fresh = useMemo(() => (deck && !blank ? make(deck.minutes) : null), [make, deck?.minutes, !deck, blank]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- 저장: 바뀐 장만 보내고, 남이 고친 장은 받아서 합친다 ---- */
  const saved = useRef(start); // 서버에 있는 모습
  const latest = useRef(deck); // 지금 모습. 화면이 다시 그려지기를 기다리지 않는다 (받은 직후에 보내면 남이 고친 것을 되돌려 버린다)
  const change = useCallback((f: (d: Deck) => Deck) => {
    if (latest.current) setDeck((latest.current = f(latest.current)));
  }, []);
  const line = useRef(Promise.resolve()); // 보내기와 받기가 엇갈리지 않게 하나씩 한다
  const queue = useCallback((job: () => Promise<void>) => void (line.current = line.current.then(job).catch(() => {})), []);
  const push = useCallback(async () => {
    const to = latest.current;
    const patch = saved.current && to && diffDeck(saved.current, to);
    if (!patch) return;
    const res = await fetch(api, { method: "PATCH", headers: { "Content-Type": "application/json", "X-From": ME }, body: JSON.stringify(patch) }).catch(() => null);
    if (res?.ok) {
      saved.current = to;
      return setMsg("");
    }
    setMsg("바꾼 것을 저장하지 못했어요. 인터넷을 확인해 주세요.");
    setTimeout(() => queue(push), 5000); // 다시 해 본다
  }, [api, queue]);
  const pull = useCallback(async () => {
    const res = await fetch(api).catch(() => null);
    const server = res?.ok ? ((await res.json()).deck as Deck | null) : null;
    if (!server) return;
    const mine = saved.current && latest.current && diffDeck(saved.current, latest.current); // 아직 안 보낸 것은 받은 것 위에 다시 얹는다
    saved.current = server;
    setDeck((latest.current = mine ? patchDeck(server, mine) : server));
  }, [api]);
  useEffect(() => {
    if (readOnly || !deck) return;
    const t = setTimeout(() => queue(push), 600);
    return () => clearTimeout(t);
  }, [deck, push, queue, readOnly]);
  useEffect(
    () => listen(streamUrl(teamId, docId), (e) => (e.type === "ready" || (e.type === "deck" && e.docId === docId && e.from !== ME)) && queue(pull)),
    [teamId, docId, queue, pull],
  );

  /* ---- 문서가 바뀌면 손대지 않은 장을 새로 만든다 ---- */
  useEffect(() => {
    if (!fresh || readOnly) return;
    change((d) => {
      const r = syncDeck(d, fresh);
      return r.changed ? { ...d, slides: r.slides } : d;
    });
  }, [fresh, readOnly, change]);
  const stale = useMemo(() => (deck && fresh ? syncDeck(deck, fresh).stale : new Set<string>()), [deck, fresh]);

  const slides = deck?.slides ?? NONE.slides;
  const of = useSlides(slides, deck?.theme ?? "sky", made, (name) => photoUrl(docId, name));
  const at = Math.max(0, slides.findIndex((s) => s.id === pick));
  const now = slides[at] as Slide | undefined;
  const origin = fresh?.find((s) => s.id === now?.id);
  const show = useShow({ url: `/api/docs/${docId}/show`, stream: streamUrl(teamId, docId), docId, on: mode === "show" && !readOnly });

  async function create(minutes: number) {
    setBusy(true);
    const slides = share(make(minutes), names);
    const res = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json", "X-From": ME }, body: JSON.stringify({ ...NONE, minutes, slides }) }).catch(() => null);
    const out = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setMsg(out?.error ?? "만들지 못했어요. 인터넷을 확인하고 다시 해 주세요.");
    saved.current = out.deck;
    setDeck((latest.current = out.deck));
    setPick(out.deck.slides[0].id);
    setMsg("");
  }

  const set = (x: Partial<Deck>) => change((d) => ({ ...d, ...x }));
  const edit = (x: Partial<Slide>) => change((d) => ({ ...d, slides: d.slides.map((s) => (s.id === now?.id ? clean({ ...s, ...x }) : s)) }));
  const move = (by: number) => {
    const list = [...slides];
    const [s] = list.splice(at, 1);
    list.splice(at + by, 0, s);
    set({ slides: list });
  };
  const insert = (s: Slide, where = at + 1) => {
    set({ slides: [...slides.slice(0, where), s, ...slides.slice(where)] });
    setPick(s.id);
  };
  const add = (x: Partial<Slide> = {}) => insert({ id: `새 장:${Math.random().toString(36).slice(2, 9)}`, base: "", look: "text", title: "", lines: [], script: "", who: now?.who ?? "", ...x });
  function remove() {
    if (!now || !deck) return;
    set({ slides: slides.filter((s) => s.id !== now.id), cut: fresh?.some((s) => s.id === now.id) ? [...deck.cut, now.id] : deck.cut });
    setPick(slides[at + 1]?.id ?? slides[at - 1]?.id ?? "");
  }
  function split() {
    if (!now) return;
    const k = Math.ceil(now.lines.length / 2);
    const rest = now.lines.slice(k);
    const next: Slide = { ...now, id: `새 장:${Math.random().toString(36).slice(2, 9)}`, base: "", look: now.look === "steps" && rest.length > 1 ? "steps" : "text", lines: rest, script: "" };
    delete next.pic;
    set({ slides: slides.flatMap((s) => (s.id === now.id ? [{ ...s, lines: s.lines.slice(0, k) }, next] : [s])) });
  }

  async function download() {
    setBusy(true);
    setMsg("");
    try {
      const { deckFile } = await later(import("@/lib/deckFile"));
      const name = fileName(`${cover.file || paper.title} 발표`, "pptx");
      await saveFile(await deckFile(of, { title: slides[0]?.title || paper.title, author: names.join(", ") }), name);
      setMsg(`"${name}" 저장했어요.`);
    } catch (e) {
      setMsg(e instanceof Error && /[가-힣]/.test(e.message) ? e.message : "파일을 만들지 못했어요. 다시 해 주세요.");
    }
    setBusy(false);
  }

  const pictures = useMemo(() => {
    const out: [string, SlidePic][] = [];
    for (const b of paper.sections.flatMap((s) => s.blocks)) {
      if (b.t === "chart") out.push([`그래프: ${b.title || b.n}`, { t: "chart", title: b.title, kind: b.kind, data: b.data }]);
      if (b.t === "table") out.push([`표: ${b.title || b.n}`, { t: "table", title: b.title, rows: b.rows }]);
      if (b.t === "photo") out.push([`사진: ${b.title || b.name}`, { t: "photo", title: b.title, name: b.name }]);
    }
    return out;
  }, [paper]);

  const total = slides.reduce((n, s) => n + secondsOf(s.script), 0) + slides.length * 2; // 장을 넘기는 시간 2초씩
  const goal = (deck?.minutes ?? 5) * 60;
  const parts = names.map((who) => {
    const mine = slides.filter((s) => s.who === who);
    return { who, n: mine.length, sec: mine.reduce((n, s) => n + secondsOf(s.script), 0) };
  });
  const gone = deck ? deck.cut.flatMap((id) => fresh?.find((s) => s.id === id) ?? []) : [];
  const laid = of.laid[at];
  const fit = total > goal * 1.12 ? ["is-red", "길어요"] : total < goal * 0.6 ? ["", "짧아요"] : ["is-ok", "맞아요"];

  const bar = (
    <OutputBar
      back={`/docs/${docId}`}
      backLabel={title}
      title="발표"
      more={
        deck && slides.length > 0 ? (
          <>
            <Link href={`/docs/${docId}/slides/remote`} className="menu-link">
              폰 리모컨
            </Link>
            <Link href={`/docs/${docId}/practice`} className="menu-link">
              질문 연습
            </Link>
            {!readOnly && (
              <>
                <hr />
                <RoomCode docId={docId} />
              </>
            )}
          </>
        ) : undefined
      }
    >
      {deck && (
        <div className="desk-files">
          <button type="button" disabled={busy || !of.ready || !slides.length} onClick={download}>
            {busy ? "만드는 중…" : "PPT 파일"}
          </button>
          <button type="button" className="btn-primary" disabled={!slides.length} onClick={() => (setStep(0), setMode("show"), !readOnly && void show.run(false))}>
            <Play size={16} aria-hidden /> 발표하기
          </button>
        </div>
      )}
    </OutputBar>
  );

  if (!deck)
    return (
      <>
        {bar}
        <div className="ui-page is-narrow">
          {text === null ? (
            <p className="ui-empty">글을 여는 중…</p>
          ) : blank ? (
            <section className="ui-sheet ui-empty">
              <p>아직 쓴 글이 없어요.</p>
              <Link href={`/docs/${docId}`} className="btn btn-primary">
                보고서 쓰러 가기
              </Link>
            </section>
          ) : readOnly ? (
            <p className="ui-sheet ui-empty">아직 만든 발표가 없어요.</p>
          ) : (
            <section className="ui-sheet">
              <div className="ui-sheet-head">
                <h2>발표 시간</h2>
              </div>
              <div className="deck-minutes">
                {MINUTES.map((m) => (
                  <button key={m} type="button" disabled={busy} onClick={() => create(m)}>
                    <b>{m}분</b>
                    <span>{make(m).length}장</span>
                  </button>
                ))}
              </div>
              {msg && <p role="alert">{msg}</p>}
            </section>
          )}
        </div>
      </>
    );

  return (
    <>
      {bar}
      <div className="ui-page is-wide">
        <div className="deck">
          <aside>
            {msg && (
              <p role="status" className="ui-banner">
                {msg}
              </p>
            )}
            {of.lost.length > 0 && <p className="ui-banner">자료실에서 못 찾은 사진: {of.lost.join(", ")}</p>}
            <section className="ui-sheet">
              <div className="ui-sheet-head">
                <h2>대본</h2>
                <span className={`ui-pill ${fit[0]}`}>{fit[1]}</span>
              </div>
              <p className="deck-time">
                <b>{sayTime(total)}</b> / {deck.minutes}분
              </p>
              <div className="ui-bar">
                <i style={{ width: `${Math.min(100, (total / goal) * 100)}%` }} />
              </div>
              <div className="seg" role="radiogroup" aria-label="발표 시간">
                {TALK_MINUTES.map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={deck.minutes === m} disabled={readOnly} onClick={() => set({ minutes: m })}>
                    {m}분
                  </button>
                ))}
              </div>
              <TalkFit
                slides={slides}
                minutes={deck.minutes}
                now={now}
                readOnly={readOnly}
                more={() => new Map(make(10).map((s) => [s.id, s.script]))}
                apply={(list) => set({ slides: list })}
              />
              {names.length > 1 && (
                <ul className="ui-list deck-parts">
                  {parts.map((p) => (
                    <li key={p.who}>
                      <span>{p.who}</span>
                      <span>{p.n ? `${p.n}장, ${sayTime(p.sec)}` : "맡은 장 없음"}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="row">
                <button type="button" className="btn btn-sm" disabled={!slides.length} onClick={() => (setStep(0), setMode("practice"))}>
                  시간 재면서 연습하기
                </button>
                <button type="button" className="btn btn-sm" disabled={!slides.length} onClick={() => setRec(true)}>
                  녹음하며 연습하기
                </button>
                {names.length > 1 && !readOnly && (
                  <button type="button" className="btn btn-sm" onClick={() => set({ slides: share(slides, names) })}>
                    말하는 시간 똑같이 나누기
                  </button>
                )}
              </div>
            </section>

            <section className="ui-sheet">
              <div className="ui-sheet-head">
                <h2>바탕</h2>
              </div>
              <div className="deck-themes" role="radiogroup" aria-label="바탕">
                {THEMES.map((t) => (
                  <button key={t.id} type="button" role="radio" aria-checked={deck.theme === t.id} disabled={readOnly} onClick={() => set({ theme: t.id })}>
                    <i className={`slide-${t.id}`} style={{ background: t.bg, color: t.accent, borderColor: t.dark ? "transparent" : undefined }}>
                      <b style={t.mark ? { background: t.mark } : undefined}>가</b>
                    </i>
                    {t.name}
                  </button>
                ))}
              </div>
            </section>

            <TalkPics
              pictures={pictures}
              slides={slides}
              readOnly={readOnly}
              add={(name, pic) => add({ look: "pic", title: pic.title || name.replace(/^\S+: /, ""), pic, script: pic.t === "chart" ? "그래프를 보시면 " : "" })}
            />
            <TalkList talk={talk} slides={slides} pick={setPick} />

            {gone.length > 0 && !readOnly && (
              <section className="ui-sheet">
                <div className="ui-sheet-head">
                  <h2>
                    뺀 장<span className="ui-num">{gone.length}</span>
                  </h2>
                </div>
                <ul className="ui-list">
                  {gone.map((s) => (
                    <li key={s.id} className="ui-row">
                      <span className="ui-row-main">
                        <span className="ui-row-title">{s.title}</span>
                      </span>
                      <button type="button" className="btn btn-sm" onClick={() => (set({ cut: deck.cut.filter((c) => c !== s.id), slides: [...slides.slice(0, at + 1), { ...s, who: now?.who ?? "" }, ...slides.slice(at + 1)] }), setPick(s.id))}>
                        다시 넣기
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>

          <nav className="deck-list" aria-label="발표 장 목록">
            {of.laid.map((l, i) => (
              <button key={l.slide.id} type="button" aria-current={i === at || undefined} aria-label={`${i + 1}장 ${l.slide.title}`} onClick={() => setPick(l.slide.id)}>
                <SlideView of={of} laid={l} />
                <span>
                  {i + 1}
                  {l.slide.who && ` ${l.slide.who}`}
                  {(stale.has(l.slide.id) || l.tight) && <em aria-label="봐 주세요">!</em>}
                </span>
              </button>
            ))}
            {!readOnly && (
              <button type="button" className="deck-add" onClick={() => add()}>
                장 넣기
              </button>
            )}
          </nav>

          <section className="deck-main">
            {laid && now ? (
              <>
                <SlideView of={of} laid={laid} />
                {stale.has(now.id) && origin && (
                  <p className="ui-banner">
                    <span>보고서가 바뀌었어요</span>
                    <button type="button" className="btn btn-sm" onClick={() => edit({ ...origin, who: now.who })}>
                      보고서대로 바꾸기
                    </button>
                  </p>
                )}
                {laid.tight && (
                  <p className="ui-banner">
                    <span>글이 많아서 작게 나와요</span>
                    {now.lines.length > 1 && !readOnly && (
                      <button type="button" className="btn btn-sm" onClick={split}>
                        두 장으로 나누기
                      </button>
                    )}
                  </p>
                )}
                <div className="ui-sheet desk-form">
                  <label>
                    제목
                    <input value={now.title} onChange={(e) => edit({ title: e.target.value })} disabled={readOnly} />
                  </label>
                  <label>
                    화면에 띄울 말
                    <textarea rows={Math.max(3, now.lines.length + 1)} value={now.lines.join("\n")} onChange={(e) => edit({ lines: e.target.value.split("\n") })} disabled={readOnly} placeholder="한 줄에 하나" />
                  </label>
                  <label>
                    대본 <span className="ui-meta">{sayTime(secondsOf(now.script))}</span>
                    <textarea rows={6} value={now.script} onChange={(e) => edit({ script: e.target.value })} disabled={readOnly} />
                  </label>
                  <div className="deck-three">
                    <label>
                      말할 사람
                      <select value={now.who} onChange={(e) => edit({ who: e.target.value })} disabled={readOnly}>
                        <option value="">안 정함</option>
                        {[...new Set([...names, now.who])].filter(Boolean).map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      모양
                      <select value={now.look} onChange={(e) => edit({ look: e.target.value as SlideLook })} disabled={readOnly}>
                        {LOOK.filter(([v]) => v !== "pic" || now.pic).map(([v, name]) => (
                          <option key={v} value={v}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      그림
                      <select
                        value={now.pic ? Math.max(0, pictures.findIndex(([, p]) => JSON.stringify(p) === JSON.stringify(now.pic))) : -1}
                        onChange={(e) => {
                          const p = pictures[Number(e.target.value)]?.[1];
                          edit(p ? { pic: p, look: "pic" } : { pic: undefined, look: now.look === "pic" ? "text" : now.look });
                        }}
                        disabled={readOnly || (!pictures.length && !now.pic)}
                      >
                        <option value={-1}>없음</option>
                        {pictures.map(([name], i) => (
                          <option key={i} value={i}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {!readOnly && (
                    <div className="row">
                      <button type="button" className="btn btn-sm" disabled={at === 0} onClick={() => move(-1)}>
                        앞으로
                      </button>
                      <button type="button" className="btn btn-sm" disabled={at === slides.length - 1} onClick={() => move(1)}>
                        뒤로
                      </button>
                      <button type="button" className="btn btn-sm" onClick={remove}>
                        빼기
                      </button>
                      {origin && isEdited(now) && !stale.has(now.id) && (
                        <button type="button" className="btn btn-sm" onClick={() => edit({ ...origin, who: now.who })}>
                          보고서대로 되돌리기
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <TalkAsk talk={talk} slide={now.id} title={now.title} me={me} canAnswer={!readOnly} />
              </>
            ) : (
              <p className="ui-sheet ui-empty">장이 없어요.</p>
            )}
          </section>
        </div>
      </div>

      {rec && slides.length > 0 && <TalkPractice docId={docId} slides={slides} goal={goal} onClose={() => setRec(false)} />}
      {mode && slides.length > 0 && (
        <Show of={of} n={mode === "show" && !readOnly ? show.n : step} go={mode === "show" && !readOnly ? show.go : setStep} close={() => setMode("")} practice={mode === "practice"} target={goal} />
      )}
    </>
  );
}

const clean = (s: Slide): Slide => {
  if (!s.pic) delete s.pic;
  return s;
};
