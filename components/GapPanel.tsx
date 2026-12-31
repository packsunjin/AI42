"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Big } from "./OneByOne";
import type { GapRequest, QuestionsT, WovenT } from "@/lib/gapAi";
import { GROUPS, newNumbers, type Extra, type Gap } from "@/lib/gaps";
import { box } from "@/lib/box";
import { later } from "@/lib/later";
import { KEY_STORAGE } from "@/lib/keyStorage";
import { standardOf, updatedLabel } from "@/lib/standards";
import { clean, formal, isNo, isUnsure, isYes } from "@/lib/tone";
import { MODEL_URL, polish, warm } from "@/lib/polishClient";
import { lazyView, nothing } from "./Later";
import type { LearnSample } from "@/lib/learnTypes";

// 학습 묻기와 보내기는 켠 사람만 쓰니 그때 받는다 (lib/learnClient.ts, lib/learnPii.ts)
const LearnAsk = lazyView(() => import("./LearnAsk"), nothing);
const sendLearn = (x: LearnSample, names: string[]) => import("@/lib/learnClient").then((m) => m.sendLearn(x, names)).catch(() => {});

const OneByOne = lazyView(() => import("./OneByOne")); // "한 문제씩"을 누를 때 받는다

/** 빈 곳 하나를 채운 결과. 못 했으면 이유(string) */
export type Filled = { undo: () => boolean; text: string } | string;
type Answers = Record<string, string>;
/** 한 번 누른 것. 되돌리면 적었던 답도 다시 보인다 */
type Step = { undo: () => boolean; answers: Answers };

const SHOWN = 12;

/*
 * 빈 곳 찾기와 질문으로 다듬기.
 * 글을 대신 쓰지 않고 묻는다. 답하면 문장이 어떻게 바뀌는지 먼저 보여 주고, "넣기"를 눌러야 들어간다.
 * 찾기와 넣기는 AI 없이 이 브라우저에서 한다. 내 키나 모둠 패스가 있으면 AI가 더 묻고, 답을 문장에 이어 준다.
 */
export default function GapPanel({
  docId, title, kind, gaps, kept, alone, serverAi, open, setOpen, one, setOne, active, setActive, getText, fill, keep, unkeep, addExtra, onAi, left = 0,
}: {
  docId: number;
  title: string;
  kind: string;
  gaps: Gap[];
  kept: number; // "이대로 두기" 한 것
  alone: boolean; // 혼자 쓰는 모둠이면 물어볼 사람이 없다
  serverAi: boolean;
  open: boolean;
  setOpen: (v: boolean) => void;
  one: boolean; // 한 문제씩 크게
  setOne: (v: boolean) => void;
  active: string;
  setActive: (id: string) => void;
  getText: () => string;
  fill: (g: Gap, next: (fresh: Gap) => string, ai?: { answer: string }) => Promise<Filled>;
  keep: (g: Gap) => () => boolean;
  unkeep: () => void;
  addExtra: (x: Extra[]) => void;
  onAi?: () => void; // 모은 재료로 쓰던 AI에게 부탁하기. 이미 받은 글이 들어 있으면 없다
  left?: number; // 빈 곳을 다 채운 뒤 할 일: 내기 전 점검에서 남은 곳
}) {
  const store = `geuljari-answers:${docId}`;
  const [answers, setAnswers] = useState<Answers>({});
  const [drafts, setDrafts] = useState<Record<string, { text: string; ai: boolean }>>({}); // 넣기 전에 고친 문장
  const [steps, setSteps] = useState<Step[]>([]);
  const [asked, setAsked] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [all, setAll] = useState(false);
  const [key, setKey] = useState("");
  const [smooth, setSmooth] = useState<Record<string, string>>({}); // 답 → 글자리 AI가 다듬은 답
  const [plain, setPlain] = useState<string[]>([]); // "내가 쓴 대로"를 누른 질문
  const [learn, setLearn] = useState(false); // 다듬은 문장을 처음 넣은 뒤에 학습에 보낼지 한 번 묻는다
  const sent = useRef(new Set<string>());
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setAnswers(JSON.parse(box().getItem(store) ?? "{}"));
    } catch {}
  }, [store]);
  useEffect(() => setKey(box().getItem(KEY_STORAGE) ?? ""), [open]);
  // 글자리 AI(이 기기에서 돈다)가 답을 다듬는다. 적다가 멈추면 다듬고, 되면 미리 보기가 바뀐다
  useEffect(() => {
    if (open || one) warm();
  }, [open, one]);
  useEffect(() => {
    const t = setTimeout(() => {
      for (const a of Object.values(answers).map((x) => x.trim())) {
        if (!a || sent.current.has(a) || isNo(a) || isYes(a)) continue;
        sent.current.add(a);
        void polish(a).then((p) => p && setSmooth((s) => ({ ...s, [a]: formal(p) })));
      }
    }, 400);
    return () => clearTimeout(t);
  }, [answers]);
  // 고른 질문을 목록 맨 위로 올린다. 그래야 답을 적어서 미리 보기가 생겨도 입력칸이 움직이지 않는다
  const typing = Boolean(answers[active]?.trim());
  const last = useRef("");
  const at = `${active} ${steps.length}`; // 답한 질문이 목록에서 사라지면 자리를 다시 맞춘다
  useEffect(() => {
    const box = list.current;
    const li = active && box?.querySelector<HTMLElement>(`[data-gap="${CSS.escape(active)}"]`);
    if (!box || !li) return;
    const fresh = last.current !== at;
    last.current = at;
    const a = li.getBoundingClientRect();
    if (getComputedStyle(box).overflowY === "auto") {
      const b = box.getBoundingClientRect();
      if (fresh || a.bottom > b.bottom) box.scrollTo({ top: box.scrollTop + a.top - b.top, behavior: "smooth" });
    } else if (li.contains(document.activeElement) && (fresh || a.bottom > (window.visualViewport?.height ?? window.innerHeight))) {
      li.scrollIntoView({ behavior: "smooth" }); // 휴대폰은 화면이 움직인다. 질문이 자판 위에 오게
    }
  }, [active, at, typing]);

  function save(next: Answers) {
    setAnswers(next);
    box().setItem(store, JSON.stringify(Object.fromEntries(Object.entries(next).filter(([, v]) => v.trim()))));
  }
  function answer(id: string, v: string) {
    save({ ...answers, [id]: v });
    setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== id)));
    setPlain((p) => p.filter((k) => k !== id));
  }
  /** 끝난 질문들의 답을 치우고, 되돌릴 수 있게 남긴다 */
  function done(gs: Gap[], undo: () => boolean, say: string) {
    const ids = gs.map((g) => g.id);
    const pick = (o: Answers, keep: boolean) => Object.fromEntries(Object.entries(o).filter(([k]) => ids.includes(k) === keep));
    setSteps((s) => [...s, { undo, answers: pick(answers, true) }]);
    save(pick(answers, false));
    setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !ids.includes(k))));
    setMsg(say);
  }

  const said = (g: Gap) => answers[g.id] ?? "";
  /** 글자리 AI가 다듬은 답 (없거나 그대로면 "") */
  const smoothOf = (g: Gap) => {
    const k = said(g).trim();
    const p = Object.hasOwn(smooth, k) ? smooth[k] : ""; // 답이 "toString"이어도
    return p && clean(p) !== clean(k) ? p : "";
  };
  /** 넣을 답: 글자리 AI가 다듬었으면 그것, 아니면 말끝만 격식체로. "내가 쓴 대로"면 적은 그대로 */
  const use = (g: Gap) => (plain.includes(g.id) ? said(g) : smoothOf(g) || formal(said(g)));
  /** 다듬어서 들어갈 문장이 달라졌는지 (말끝만 바뀌는 것은 문장 틀이 어차피 바꾸면 같다) */
  const tidy = (g: Gap) => Boolean(g.make) && use(g) !== said(g) && g.make!(use(g)) !== g.make!(said(g));
  /** AI가 보탠 것에 "맞아"라고 답했는지 */
  const right = (g: Gap) => Boolean(g.sure) && isYes(said(g));
  const has = (g: Gap) => Boolean(g.make && (clean(said(g)) || isNo(said(g)) || right(g)));
  const fills = (g: Gap) => has(g) && !isNo(said(g)) && !right(g);
  const ready = gaps.filter(fills);
  /** 안 한 일이나 모르는 것을 AI가 쓴 문장은 빼는 게 낫다. 내가 쓴 숫자나 출처를 모르는 것뿐이면 그대로 두고 넘어간다 */
  const drops = (g: Gap) => Boolean(g.quote) && (g.sure || !isUnsure(said(g)) || g.group === 3);

  /** 글에 넣고 기록한다 (AI 활용 내역, 기여도). 못 넣었으면 이유(string) */
  async function put(g: Gap) {
    const d = drafts[g.id];
    const a = use(g);
    // 같은 문장의 다른 빈칸을 먼저 채웠으면, 고쳐 둔 문장 대신 지금 문장에 답을 넣는다
    const r = await fill(g, (now) => (d && now.quote === g.quote ? d.text : now.make!(a)), d?.ai ? { answer: a } : undefined);
    if (typeof r === "string") return r;
    // 학습을 켠 사람만: 다듬기 결과와 고른 것 (가리기는 sendLearn 안에서). 아직 안 물었으면 넣은 뒤에 한 번 묻는다
    const p = smoothOf(g);
    if (p) {
      void sendLearn({ kind: "polish", rough: said(g).trim(), ai: p, choice: d && !d.ai ? "edit" : plain.includes(g.id) ? "mine" : "ai", final: d && !d.ai ? d.text : a, model: MODEL_URL.split("/").pop()!, doc: kind, section: "" }, []);
      setLearn(true);
    }
    void fetch(`/api/docs/${docId}/gaps`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: g.ask, text: r.text, ai: d?.ai ? true : p && !plain.includes(g.id) ? "local" : false }),
    });
    return r.undo;
  }

  async function submit(g: Gap) {
    // 다음 질문으로 바로 넘어간다 (휴대폰 자판이 닫히지 않게 먼저 옮긴다)
    const next = gaps.slice(gaps.indexOf(g) + 1).find((x) => x.make && !has(x));
    if (next) {
      list.current?.querySelector<HTMLInputElement>(`[data-gap="${CSS.escape(next.id)}"] input`)?.focus({ preventScroll: true });
      setActive(next.id);
    }
    if (!has(g)) return; // 빈 채로 엔터: 넘어가기만
    if (right(g)) return skip(g, "확인했어요.");
    if (isNo(said(g))) return drops(g) ? remove(g) : skip(g, "모르는 건 넘어갔어요.");
    const r = await put(g);
    if (typeof r === "string") setMsg(r);
    else done([g], r, "넣었어요.");
  }

  async function submitAll() {
    const ok: Gap[] = [];
    const undos: (() => boolean)[] = [];
    let err = "";
    // 뒤에서부터 넣어야 앞 문장의 자리가 밀리지 않는다
    for (const g of [...ready].reverse()) {
      const r = await put(g);
      if (typeof r === "string") err = r;
      else {
        ok.push(g);
        undos.unshift(r); // 되돌릴 때는 나중에 넣은 것부터
      }
    }
    if (ok.length) done(ok, () => undos.map((u) => u()).every(Boolean), `${ok.length}곳을 채웠어요.${err ? ` 못 넣은 것도 있어요. ${err}` : ""}`);
    else setMsg(err);
  }

  async function remove(g: Gap) {
    const r = await fill(g, () => "");
    if (typeof r === "string") setMsg(r);
    else done([g], r.undo, g.cuts ? "지웠어요." : "문장을 뺐어요.");
  }
  const skip = (g: Gap, say: string) => done([g], keep(g), say);
  function undo() {
    const last = steps[steps.length - 1];
    setSteps(steps.slice(0, -1));
    const ok = last.undo();
    if (ok) save({ ...answers, ...last.answers });
    setMsg(ok ? "되돌렸어요." : "그새 글이 바뀌어서 되돌리지 못했어요. '버전 기록'에서 되돌릴 수 있어요.");
  }

  async function askTeam(g: Gap) {
    const r = await fetch(`/api/docs/${docId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: `@모두 ${g.ask}`, quote: g.quote || g.place || "" }),
    });
    if (r.ok) setAsked((a) => [...a, g.id]);
    setMsg(r.ok ? "모둠원 모두에게 알림을 보냈어요. 답은 댓글로 와요." : "보내지 못했어요. 다시 해 주세요.");
  }

  async function ai<T>(r: GapRequest): Promise<T> {
    if (!serverAi) {
      const { askGaps } = await later(import("@/lib/myClaude"));
      return (await askGaps(key, kind, title, getText(), r)) as T;
    }
    const res = await fetch(`/api/docs/${docId}/gaps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(r),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error ?? "AI를 부르지 못했어요.");
    return d as T;
  }
  async function run(what: string, job: () => Promise<string>) {
    setBusy(what);
    setMsg("");
    try {
      setMsg(await job());
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "잘 안 됐어요. 잠깐 뒤에 다시 눌러 주세요.");
    } finally {
      setBusy("");
    }
  }
  /** AI가 답을 원래 문장에 자연스럽게 잇는다. 바로 넣지 않고 미리 보기만 바꾼다. */
  const weave = () =>
    run("weave", async () => {
      const { sentences } = await ai<WovenT>({
        mode: "weave",
        items: ready.map((g) => ({ quote: g.quote, place: g.place ?? "", ask: g.ask, answer: use(g) })),
      });
      const got = sentences.filter((s) => ready[s.n] && s.text.trim());
      setDrafts((d) => ({ ...d, ...Object.fromEntries(got.map((s) => [ready[s.n].id, { text: s.text.trim(), ai: true }])) }));
      return got.length ? `${got.length}개를 이었어요. 읽어 보고 넣으세요.` : "AI가 이을 문장을 찾지 못했어요.";
    });
  const more = () =>
    run("ask", async () => {
      const { questions } = await ai<QuestionsT>({ mode: "ask", asked: gaps.map((g) => `${g.quote} → ${g.ask}`) });
      const now = getText();
      const fit = questions.filter((q) => q.quote && now.includes(q.quote));
      addExtra(fit);
      return fit.length ? `질문 ${fit.length}개를 더 받았어요.` : "더 물을 것이 없대요.";
    });

  /** 질문 하나. big: 한 문제씩 크게 볼 때 (components/OneByOne.tsx) */
  const item = (g: Gap, big?: Big) => (
    <form
      key={big ? "one" : g.id}
      data-gap={g.id}
      className={big ? "gap big" : g.id === active ? "gap on" : "gap"}
      onFocus={(e) => e.target.tagName === "INPUT" && setActive(g.id)}
      onSubmit={(e) => {
        e.preventDefault();
        submit(g);
      }}
    >
      {!big && g.group !== gaps[gaps.indexOf(g) - 1]?.group && <h3>{GROUPS[g.group]}</h3>}
      {(g.quote || g.place || g.hint) && (
        <button type="button" className="gap-quote" onClick={() => setActive(g.id)}>
          {g.quote ? `“${g.quote}”` : g.place ? `‘${g.place}’ 칸` : g.hint}
        </button>
      )}
      <b>{g.ask}</b>
      {g.why && <small>{g.why}</small>}
      {g.cuts && (
        <button type="button" className="btn-sm btn-primary" onClick={() => remove(g)}>한 번에 지우기</button>
      )}
      {g.sure && (
        <button type="button" className="btn-sm btn-primary" onClick={() => skip(g, "확인했어요.")}>맞아요</button>
      )}
      {g.make && (
        <div className="gap-in">
          <input
            aria-label={g.ask}
            value={answers[g.id] ?? ""}
            placeholder={g.hint || "짧게 답해도 돼요"}
            maxLength={500}
            autoComplete="off"
            enterKeyHint="next"
            onChange={(e) => answer(g.id, e.target.value)}
          />
          {big?.mic}
          <button type="submit" className="btn-sm" disabled={!has(g)} onMouseDown={(e) => e.preventDefault()}>
            {right(g) ? "맞아요" : !has(g) || !isNo(said(g)) ? "넣기" : drops(g) ? "빼기" : "넘기기"}
          </button>
        </div>
      )}
      {has(g) &&
        (right(g) ? (
          <small>글은 그대로</small>
        ) : isNo(said(g)) ? (
          <small>{drops(g) ? "이 문장은 빼는 게 좋아요" : "글은 그대로"}</small>
        ) : (
          <div className="gap-new">
            {g.note?.(said(g)) ? (
              <small role="alert">{g.note(said(g))}</small>
            ) : drafts[g.id] ? (
              <small>{drafts[g.id].ai ? "AI가 이은 문장" : "들어갈 문장"}</small>
            ) : tidy(g) || plain.includes(g.id) ? (
              <small>
                {tidy(g) ? "다듬은 문장 " : "적은 대로 "}
                <button type="button" className="btn-sm btn-ghost" onClick={() => setPlain((p) => (p.includes(g.id) ? p.filter((k) => k !== g.id) : [...p, g.id]))}>
                  {tidy(g) ? "내가 쓴 대로" : "다듬은 대로"}
                </button>
              </small>
            ) : (
              <small>들어갈 문장</small>
            )}
            <textarea
              aria-label="들어갈 문장"
              rows={2}
              value={drafts[g.id]?.text ?? g.make!(use(g)).trimStart()}
              onChange={(e) => {
                const text = e.target.value;
                setDrafts((d) => ({ ...d, [g.id]: { text, ai: d[g.id]?.ai ?? false } }));
              }}
            />
            {drafts[g.id]?.ai && newNumbers(g.quote + answers[g.id], drafts[g.id].text).length > 0 && (
              <small role="alert">답에 없던 숫자: {newNumbers(g.quote + answers[g.id], drafts[g.id].text).join(", ")}</small>
            )}
          </div>
        ))}
      {(big || (g.id === active && !g.cuts)) && (
        <div className="row gap-more">
          {big && <button type="button" className="btn-sm" onClick={big.later}>나중에</button>}
          {g.quote && !g.cuts && <button type="button" className="btn-sm btn-ghost" onClick={() => remove(g)}>이 문장 빼기</button>}
          {!alone && (
            <button type="button" className="btn-sm btn-ghost" disabled={asked.includes(g.id)} onClick={() => askTeam(g)}>
              {asked.includes(g.id) ? "물어봤어요" : "모둠에 묻기"}
            </button>
          )}
          {!g.sure && <button type="button" className="btn-sm btn-ghost" onClick={() => skip(g, "이대로 뒀어요.")}>이대로 두기</button>}
        </div>
      )}
      {big && learn && <LearnAsk />}
    </form>
  );

  const canAi = serverAi || Boolean(key);
  const shown = all ? gaps : gaps.slice(0, SHOWN);

  return (
    <section className={open && gaps.length ? "card gaps open" : "card gaps"} id="gaps">
      <h2>빈 곳<span className="ui-num">{gaps.length}</span></h2>
      {gaps.length === 0 ? (
        !getText().trim() ? (
          <p className="ui-empty">빈 곳이 없어요</p>
        ) : left > 0 ? (
          <p className="ui-empty">빈 곳이 없어요. 점검 {left}곳</p>
        ) : (
          <>
            <p className="ui-empty">빈 곳이 없어요</p>
            <Link href={`/docs/${docId}/paper`} className="btn btn-primary">완성본 보기</Link>
          </>
        )
      ) : !open ? (
        <>
          <div className="row">
            <button type="button" className="btn-primary" onClick={() => setOpen(true)}>질문에 답하면서 채우기</button>
            <button type="button" onClick={() => setOne(true)}>한 문제씩</button>
          </div>
        </>
      ) : (
        <>
          <small className="ui-meta">{standardOf(kind).label} 기준, {updatedLabel()}</small>
          <div className="gap-list" ref={list}>
            {shown.map((g) => item(g))}
            {!all && gaps.length > SHOWN && (
              <button type="button" className="btn-sm" onClick={() => setAll(true)}>{gaps.length - SHOWN}곳 더 보기</button>
            )}
          </div>
        </>
      )}
      <div className="row gap-foot">
        {msg && <span role="status">{msg}</span>}
        {learn && !one && <LearnAsk />}
        {steps.length > 0 && <button type="button" className="btn-sm btn-ghost" onClick={undo}>되돌리기</button>}
        {open && ready.length > 1 && (
          <button type="button" className="btn-sm btn-primary" disabled={!!busy} onClick={submitAll}>답한 {ready.length}개 한꺼번에 넣기</button>
        )}
        {open && canAi && ready.length > 0 && (
          <button type="button" className="btn-sm" disabled={!!busy} onClick={weave}>{busy === "weave" ? "잇는 중…" : "AI로 자연스럽게 잇기"}</button>
        )}
        {open && canAi && gaps.length > 0 && (
          <button type="button" className="btn-sm" disabled={!!busy} onClick={more}>{busy === "ask" ? "읽는 중…" : "AI에게 질문 더 받기"}</button>
        )}
        {kept > 0 && (
          <button type="button" className="btn-sm btn-ghost" onClick={unkeep}>이대로 둔 {kept}곳 다시 보기</button>
        )}
        {open && gaps.length > 0 && <button type="button" className="btn-sm btn-ghost" onClick={() => setOne(true)}>한 문제씩</button>}
        {open && gaps.length > 0 && <button type="button" className="btn-sm btn-ghost" onClick={() => setOpen(false)}>접기</button>}
      </div>
      {one && (
        <OneByOne
          gaps={gaps}
          active={active}
          count={steps.length}
          said={said}
          answer={answer}
          item={item}
          msg={msg}
          undo={steps.length ? undo : undefined}
          onClose={() => setOne(false)}
          end={
            <>
              {onAi ? (
                <button type="button" className="btn-primary" onClick={onAi}>쓰던 AI로 초안 쓰기</button>
              ) : (
                <Link href={`/docs/${docId}/paper`} className="btn btn-primary">완성본 보기</Link>
              )}
              <button type="button" onClick={() => setOne(false)}>글 보기</button>
            </>
          }
        />
      )}
    </section>
  );
}
