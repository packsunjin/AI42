"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Box, ChevronLeft, ChevronRight, Clapperboard, Copy, Download, Link2, Pause, Play, Search, Sparkles, Square, X } from "lucide-react";
import Galaxy, { analyze } from "./Galaxy";
import Cosmos, { newView } from "./Cosmos";
import ZoomButtons from "./ZoomButtons";
import { aiGraph, keywordGraph, sentencesWith } from "@/lib/keywords";
import { analyze as runAi, cachedAnalysis, KEY_STORAGE, savePng } from "@/lib/galaxyClient";
import { box } from "@/lib/box";
import { shareGalaxy } from "@/app/actions";
import type { AnalysisT } from "@/lib/galaxyAi";
import { setCareer } from "@/app/actions";
import { toast } from "./Toast";

/**
 * 화면 전체로 펼친 키워드 우주.
 * 둘러볼 때는 입체, 별을 고르면 평면으로 펼쳐서 읽기 쉽게. 오른쪽에 진로 별, 외톨이 별, 고른 낱말의 문장.
 */
export default function SpaceView({
  title,
  text,
  sources,
  career = "",
  owners,
  people,
  onClose,
  onFind,
  target,
  serverAi = false,
  skip = [],
}: {
  title: string;
  text: string;
  /** 모둠 전체 보기: 문장이 어느 문서에서 나왔는지 */
  sources?: { title: string; text: string }[];
  career?: string;
  owners?: Record<string, number>;
  people?: Record<number, { name: string; h: number }>;
  onClose: () => void;
  onFind?: (word: string) => void;
  /** AI 분석 대상 */
  target: { docId?: number; teamId?: number };
  serverAi?: boolean;
  skip?: string[]; // 키워드로 안 볼 이름들 (모둠원)
}) {
  const [pick, setPick] = useState<string | null>(null);
  const [flat, setFlat] = useState(false);
  const [goal, setGoal] = useState(career);
  const [draft, setDraft] = useState(career);
  const [colorBy, setColorBy] = useState<"idea" | "person">("idea");
  const [saving, startSave] = useTransition();
  const tkey = target.docId ? `d${target.docId}` : `t${target.teamId}`;
  const [ai, setAi] = useState<AnalysisT | null>(null);
  const [useAi, setUseAi] = useState(true);
  const [canAi, setCanAi] = useState(serverAi); // Claude 를 부를 수 있나 (모둠 패스 또는 내 키). 없으면 글자리가 고른 키워드만
  useEffect(() => setCanAi(serverAi || !!box().getItem(KEY_STORAGE)), [serverAi]);
  const [aiBusy, setAiBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [sharing, setSharing] = useState(false);
  async function share(on: boolean) {
    setSharing(true);
    try {
      const token = await shareGalaxy(target, on);
      const url = on && typeof token === "string" && token ? `${location.origin}/share/${token}` : "";
      setShareUrl(url);
      if (url) await navigator.clipboard?.writeText(url).then(() => toast("링크를 복사했어요"), () => {});
    } finally {
      setSharing(false);
    }
  }
  const root = useRef<HTMLDivElement>(null);
  const view = useRef(newView());
  /** 감상 모드: null = 끔, 0 = 제목, 1.. = 별 하나씩, 마지막 = 전체 */
  const [scene, setScene] = useState<number | null>(null);
  const [hold, setHold] = useState(false);
  const [more, setMore] = useState(false);
  const [aiMsg, setAiMsg] = useState("");
  const [query, setQuery] = useState("");

  /* 화면을 꽉 채우도록 지도 칸의 실제 크기를 잰다 */
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1200, h: 760 });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.max(320, Math.round(e.contentRect.width));
      const h = Math.max(300, Math.round(e.contentRect.height));
      setSize((s) => (Math.abs(s.w - w) > 8 || Math.abs(s.h - h) > 8 ? { w, h } : s));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* 시간 여행: 저장된 버전마다 어떤 별이 떠 있었는지 */
  const [versions, setVersions] = useState<{ id: number; at: string; name: string | null; text: string }[]>([]);
  const [step, setStep] = useState(-1); // -1 = 지금
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!target.docId) return;
    fetch(`/api/docs/${target.docId}/versions`)
      .then((r) => (r.ok ? r.json() : []))
      .then((v) => setVersions(Array.isArray(v) ? v : []))
      .catch(() => {});
  }, [target.docId]);
  useEffect(() => setAi(cachedAnalysis(tkey, text, goal)), [tkey, text, goal]);
  const on = useAi && ai ? ai : null;
  const skipKey = skip.join(",");
  const graph = useMemo(() => (on ? aiGraph(text, on, goal) : keywordGraph(text, 40, goal, skipKey ? skipKey.split(",") : [])), [text, goal, on, skipKey]);
  const info = useMemo(() => analyze(graph), [graph]);
  const last = versions.length; // 이 번호 = 지금
  const at = step < 0 ? last : step;
  const has = (t: string, w: string) => termsOf(w).some((x) => t.includes(x));
  const seenAt = (i: number) =>
    i >= last ? null : new Set(graph.nodes.filter((k) => has(versions[i].text, k.word)).map((k) => k.word));
  const visible = useMemo(() => seenAt(at), [at, versions, graph]); // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = useMemo(() => {
    if (step < 0 && !playing) return null;
    const now = seenAt(at) ?? new Set(graph.nodes.map((k) => k.word));
    const before = at > 0 ? seenAt(at - 1) : new Set<string>();
    return new Set([...now].filter((w) => !before?.has(w)));
  }, [at, versions, graph, playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      if (at >= last) setPlaying(false);
      else setStep(at + 1 >= last ? -1 : at + 1);
    }, 1100);
    return () => clearTimeout(id);
  }, [playing, at, last]);
  const play = () => {
    if (playing) return setPlaying(false);
    setPick(null);
    setFlat(true);
    setStep(0);
    setPlaying(true);
  };
  const when = (iso: string) => {
    const d = new Date(iso.replace(" ", "T") + "Z");
    return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const shown = visible ? visible.size : graph.nodes.length;
  const lit = (i: number) => !visible || graph.nodes[i].goal || visible.has(graph.nodes[i].word);
  const lines_ = graph.edges.filter((e) => lit(e.a) && lit(e.b)).length;
  const top = graph.nodes
    .filter((k) => !k.goal)
    .slice()
    .sort((a, b) => b.n - a.n)
    .slice(0, 10);

  async function runAnalysis() {
    setAiBusy(true);
    setAiMsg("개념 지도 그리는 중…");
    try {
      const out = await runAi({ target, title, text, career: goal, serverAi });
      setAi(out);
      setUseAi(true);
      setAiMsg("");
    } catch (err) {
      setAiMsg(err instanceof Error ? err.message : "AI 분석을 하지 못했어요.");
    } finally {
      setAiBusy(false);
    }
  }

  /* 감상 모드: 많이 쓴 별부터 하나씩 날아가며 그 말이 나온 문장을 자막으로 */
  const cast = top.slice(0, 7);
  const end = cast.length + 1;
  const showing = scene !== null;
  const star = scene !== null && scene > 0 && scene < end ? cast[scene - 1] : null;
  const startShow = () => {
    setPick(null);
    setQuery("");
    setPlaying(false);
    setStep(-1);
    setFlat(false);
    setHold(false);
    setScene(0);
    view.current.intro++;
    root.current?.requestFullscreen?.().catch(() => {});
  };
  const stopShow = () => {
    setScene(null);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    if (scene === null || hold || scene >= end) return;
    const id = setTimeout(() => setScene(scene + 1), scene === 0 ? 5200 : 6500);
    return () => clearTimeout(id);
  }, [scene, hold, end]);
  useEffect(() => {
    const out = () => !document.fullscreenElement && setScene(null);
    document.addEventListener("fullscreenchange", out);
    return () => document.removeEventListener("fullscreenchange", out);
  }, []);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (showing) {
        if (e.key === "Escape") stopShow();
        else if (e.key === "ArrowRight") setScene((n) => Math.min(end, (n ?? 0) + 1));
        else if (e.key === "ArrowLeft") setScene((n) => Math.max(0, (n ?? 0) - 1));
        else return;
        e.preventDefault();
      } else if (e.key === "Escape") onClose();
      else if (e.key === "Tab" && root.current) {
        // 창 밖으로 Tab 이 나가지 않게 (aria-modal)
        const f = [...root.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null || x === document.activeElement);
        if (!f.length) return;
        const at = f.indexOf(document.activeElement as HTMLElement);
        if (at === -1 || (e.shiftKey ? at === 0 : at === f.length - 1)) {
          e.preventDefault();
          f[e.shiftKey ? f.length - 1 : 0].focus();
        }
      }
    };
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = prev;
    };
  }, [onClose, showing, end]);

  const choose = (w: string | null) => {
    setPick(w);
    if (w) {
      setFlat(true); // 고르면 평면으로 펼쳐서 읽기 쉽게
      onFind?.(w);
    }
  };

  // AI 개념이면 글에 나온 여러 표현으로 문장을 찾는다
  function termsOf(w: string) {
    return [w, ...(on?.concepts.find((c) => c.name === w)?.aliases ?? [])].filter(Boolean);
  }
  const find = (t: string, max: number, word = pick!) => {
    const seen = new Set<string>();
    return termsOf(word)
      .flatMap((w) => sentencesWith(t, w, max))
      .filter((l) => !seen.has(l) && seen.add(l))
      .slice(0, max);
  };
  const lines = pick
    ? sources
      ? sources.flatMap((s) => find(s.text, 3).map((l) => ({ from: s.title, l })))
      : find(text, 8).map((l) => ({ from: "", l }))
    : [];

  const line = star ? (find(text, 1, star.word)[0] ?? "") : "";
  const cut = star ? (termsOf(star.word).find((w) => line.includes(w)) ?? "") : "";
  const mates = star ? graph.edges.filter((e) => graph.nodes[e.a].word === star.word || graph.nodes[e.b].word === star.word).length : 0;

  return createPortal(
    <div ref={root} className={showing ? (star ? "space space-show" : "space space-show show-wide") : "space"} role="dialog" aria-modal="true" aria-label={`${title} 키워드 우주`}>
      <Cosmos view={view} stage={stage} />
      <div className="space-map">
        <div className="space-tools">
          <button type="button" className="space-play" onClick={startShow}>
            <Clapperboard size={15} /> 감상하기
          </button>
          <div className="space-seg" role="group" aria-label="보기 방식">
            <button type="button" aria-pressed={!flat} onClick={() => setFlat(false)}>
              <Box size={14} /> 입체
            </button>
            <button type="button" aria-pressed={flat} onClick={() => setFlat(true)}>
              <Square size={14} /> 평면
            </button>
          </div>
          {owners && people && (
            <div className="space-seg" role="group" aria-label="색 기준">
              <button type="button" aria-pressed={colorBy === "idea"} onClick={() => setColorBy("idea")}>
                생각 묶음별
              </button>
              <button type="button" aria-pressed={colorBy === "person"} onClick={() => setColorBy("person")}>
                쓴 사람별
              </button>
            </div>
          )}
          {ai && (
            <div className="space-seg" role="group" aria-label="지도 종류">
              <button type="button" aria-pressed={useAi} onClick={() => setUseAi(true)}>
                AI 개념
              </button>
              <button type="button" aria-pressed={!useAi} onClick={() => setUseAi(false)}>
                낱말 세기
              </button>
            </div>
          )}
          {canAi && (
            <button type="button" className="space-ai" onClick={runAnalysis} disabled={aiBusy}>
              <Sparkles size={14} /> {aiBusy ? "분석 중" : ai ? "AI로 다시 분석" : "AI로 분석"}
            </button>
          )}
          <button
            type="button"
            className="space-ghost"
            onClick={() => {
              const svg = document.querySelector<SVGSVGElement>(".space svg.galaxy");
              if (svg) savePng(svg, title, root.current?.querySelector<HTMLCanvasElement>("canvas.cosmos"));
            }}
          >
            <Download size={14} /> 이미지로 저장
          </button>
          <button type="button" className="space-ghost" onClick={() => share(!shareUrl)} disabled={sharing}>
            <Link2 size={14} /> {shareUrl ? "공유 끄기" : "공유 링크"}
          </button>
          {shareUrl && (
            <span className="space-hint" role="status">
              링크 복사됨: <a href={shareUrl}>{shareUrl}</a>
            </span>
          )}
          <label className="space-find">
            <Search size={14} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="별 찾기"
              aria-label="별 찾기"
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                const hit = graph.nodes.find((k) => k.word.includes(query.trim()));
                if (query.trim() && hit) choose(hit.word);
              }}
            />
          </label>
        </div>
        <div className={`space-stage${last > 0 ? " has-time" : ""}`} ref={stage}>
        <p className="space-stats" aria-live="polite">
          별 <b>{shown}</b>개 &nbsp; 별자리 선 <b>{lines_}</b>개
          {info.lonely.length > 0 && (
            <>
              {" "}
              &nbsp; 외톨이 별 <b>{info.lonely.length}</b>개
            </>
          )}
        </p>
        <Galaxy
          text={text}
          width={size.w}
          height={size.h}
          max={40}
          selected={pick}
          onSelect={choose}
          goal={goal}
          skip={skip}
          owners={owners}
          people={people}
          colorBy={colorBy}
          ai={on}
          flat={flat}
          onFlatChange={setFlat}
          visible={visible}
          fresh={fresh}
          query={query}
          bare
          view={view}
          aim={star ? star.word : pick}
          aimZoom={star ? 2.3 : 1.35}
          aimY={star ? -0.1 : 0}
        />
        <ZoomButtons view={view} />
        {colorBy === "person" && people && (
          <div className="space-legend">
            {Object.entries(people).map(([id, p]) => (
              <span key={id}>
                <i style={{ background: `hsl(${p.h} 85% 70%)` }} />
                {p.name}
              </span>
            ))}
          </div>
        )}
        {last > 0 && (
          <div className="space-time" role="group" aria-label="시간 여행">
            <button type="button" onClick={play} aria-label={playing ? "멈추기" : "처음부터 재생"}>
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <div>
              <input
                type="range"
                min={0}
                max={last}
                value={at}
                aria-label="버전 고르기"
                onChange={(e) => {
                  setPlaying(false);
                  const v = Number(e.target.value);
                  setStep(v >= last ? -1 : v);
                }}
              />
            </div>
            <p className="space-time-label" aria-live="polite">
              <b>{at >= last ? "지금" : `${at + 1}번째 저장`}</b>
              {at >= last ? `버전 ${last}개` : `${when(versions[at].at)}${versions[at].name ? `, ${versions[at].name}` : ""}`}
            </p>
          </div>
        )}
        </div>
      </div>

      {showing && (
        <div className="show" aria-live="polite">
          <i className="show-bar" />
          <div className="show-text" key={scene}>
            {star ? (
              <>
                <h2>{star.word}</h2>
                {line && (
                  <p>
                    {cut ? (
                      <>
                        {line.slice(0, line.indexOf(cut))}
                        <mark>{cut}</mark>
                        {line.slice(line.indexOf(cut) + cut.length)}
                      </>
                    ) : (
                      line
                    )}
                  </p>
                )}
                <small>
                  {star.n}번, 이어진 별 {mates}
                </small>
              </>
            ) : scene === 0 ? (
              <div className="show-title">
                <h2>{title}</h2>
                <small>
                  별 {graph.nodes.length}, 선 {graph.edges.length}
                </small>
              </div>
            ) : (
              <div className="show-title">
                <h2>여기까지, 우리가 쓴 우주</h2>
                <small>{title}</small>
              </div>
            )}
          </div>
          <div className="show-ctl">
            <ol aria-hidden>
              {Array.from({ length: end + 1 }, (_, i) => (
                <li key={i} className={i < scene! ? "past" : i === scene ? (hold ? "now hold" : "now") : ""} style={{ "--len": i === 0 ? "5.2s" : "6.5s" } as React.CSSProperties} />
              ))}
            </ol>
            <button type="button" onClick={() => setScene(Math.max(0, scene! - 1))} aria-label="이전 별">
              <ChevronLeft size={18} />
            </button>
            <button type="button" onClick={() => (scene! >= end ? startShow() : setHold(!hold))} aria-label={scene! >= end ? "처음부터 다시" : hold ? "이어서 보기" : "잠깐 멈추기"}>
              {hold || scene! >= end ? <Play size={17} /> : <Pause size={17} />}
            </button>
            <button type="button" onClick={() => setScene(Math.min(end, scene! + 1))} aria-label="다음 별">
              <ChevronRight size={18} />
            </button>
            <button type="button" className="show-end" onClick={stopShow}>
              끝내기
            </button>
          </div>
        </div>
      )}

      <aside className="space-side">
        <div className="space-head">
          <div>
            <h2>{title}</h2>
            <small>별 {graph.nodes.filter((k) => !k.goal).length}개</small>
          </div>
          <button type="button" className="space-x" onClick={onClose} aria-label="닫기">
            <X />
          </button>
        </div>

        {pick && (
          <div className="space-lines">
            <h3>&quot;{pick}&quot;가 나온 문장</h3>
            {lines.length ? (
              <ul>
                {lines.map((x, i) => (
                  <li key={i}>
                    {x.from && <small>{x.from}</small>}
                    {x.l}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="space-help">문장을 찾지 못했어요.</p>
            )}
          </div>
        )}

        {aiMsg && <p className="space-note">{aiMsg}</p>}
        {on && (
          <div className="space-block">
            <h3>AI가 읽은 탐구 흐름</h3>
            <p className="space-help" style={{ color: "#d6d5f5" }}>
              {on.summary}
            </p>
            <ul className="space-groups">
              {on.groups.map((g) => (
                <li key={g.name}>
                  <b>{g.name}</b> {g.summary}
                </li>
              ))}
            </ul>
          </div>
        )}
        {on && on.questions.length > 0 && (
          <div className="space-block">
            <h3>다음 탐구 질문</h3>
            <ul className="space-qs">
              {on.questions.map((q) => (
                <li key={q.question}>
                  <p>{q.question}</p>
                  <div>
                    {q.connects.map((c) => (
                      <button key={c} type="button" onClick={() => choose(c)}>
                        {c}
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-label="질문 복사"
                      data-tip="질문 복사"
                      onClick={() => navigator.clipboard?.writeText(q.question).then(() => toast("복사했어요"), () => toast("복사하지 못했어요", "error"))}
                      className="space-copy"
                    >
                      <Copy size={12} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <form
          className="space-goal"
          onSubmit={(e) => {
            e.preventDefault();
            startSave(async () => { const g = await setCareer(draft); if (typeof g === "string") setGoal(g); }); // 둘러보기는 { error }
          }}
        >
          <label htmlFor="career">내 진로</label>
          <div>
            <input
              id="career"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="예: 해양생물학, 환경공학"
              maxLength={40}
            />
            <button type="submit" disabled={saving || draft.trim() === goal}>
              {saving ? "저장 중" : goal ? (draft.trim() ? "바꾸기" : "지우기") : "띄우기"}
            </button>
          </div>
        </form>
        {info.hasGoal &&
          (info.goalLinks.length ? (
            <p className="space-note ok">
              진로 별과 이어진 말: {info.goalLinks.slice(0, 6).map((x) => x.word).join(", ")}
            </p>
          ) : (
            <p className="space-note warn">
              진로와 이어진 문장 없음
            </p>
          ))}

        {info.lonely.length > 0 && (
          <div className="space-block">
            <h3>혼자인 말 {info.lonely.length}개</h3>
            <ul className="space-lonely">
              {info.lonely.slice(0, more ? 20 : 3).map((w) => (
                <li key={w}>
                  <button type="button" aria-pressed={pick === w} onClick={() => choose(pick === w ? null : w)}>
                    <b>{w}</b>
                    <span>{find(text, 1, w)[0] ?? "문장 보기"}</span>
                  </button>
                </li>
              ))}
            </ul>
            {info.lonely.length > 3 && (
              <button type="button" className="space-more" onClick={() => setMore(!more)}>
                {more ? "접기" : `${info.lonely.length - 3}개 더 보기`}
              </button>
            )}
          </div>
        )}

        <div className="space-block">
          <h3>{on ? "핵심 개념" : "많이 쓴 말"}</h3>
          <ol className="space-top">
            {top.map((k) => (
              <li key={k.word}>
                <button type="button" aria-pressed={pick === k.word} onClick={() => choose(pick === k.word ? null : k.word)}>
                  <span>{k.word}</span>
                  <i style={{ width: `${(k.n / Math.max(1, top[0].n)) * 100}%` }} />
                  <b>{k.n}번</b>
                </button>
              </li>
            ))}
          </ol>
        </div>

      </aside>
    </div>,
    document.body,
  );
}
