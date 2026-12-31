"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";
import { toast } from "./Toast";
import type { Slide } from "@/lib/deck";
import { shareOf } from "@/lib/talk";
import { clock, sayTime, useAwake, useSeconds } from "@/lib/useShow";
import { fillerCount, fillersOf, fillerText, keepRun, paceOf, paceWord, pastRuns, summarize, syllablesOf, timeWord, type PracticeRun, type PracticeSlide } from "@/lib/talkPractice";

/* 브라우저 말 알아듣기 (크롬, 사파리). TS 기본 타입에 없어서 쓰는 만큼만 */
type Heard = { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> };
type Ear = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: Heard) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const earOf = (): (new () => Ear) | null => {
  const w = globalThis as unknown as { SpeechRecognition?: new () => Ear; webkitSpeechRecognition?: new () => Ear };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/**
 * 녹음하며 연습하기: 장마다 대본을 보며 말하고, 끝나면 장마다 걸린 시간, 빠르기, 군말, 다시 듣기.
 * 녹음과 말한 글은 이 화면에만 있다 (서버로 안 보낸다). 숫자만 이 기기에 남는다
 */
export default function TalkPractice({ docId, slides, goal, onClose }: { docId: number; slides: Slide[]; goal: number; onClose: () => void }) {
  const goals = shareOf(slides, goal);
  const [at, setAt] = useState(-1); // -1: 시작 전, slides.length: 끝
  const [since, setSince] = useState<number | null>(null);
  const [done, setDone] = useState<PracticeSlide[]>([]);
  const [clips, setClips] = useState<string[]>([]);
  const [mic, setMic] = useState(true);
  const [runs, setRuns] = useState<PracticeRun[]>([]);
  const seconds = useSeconds(since);
  useAwake(at >= 0 && at < slides.length);

  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const ear = useRef<Ear | null>(null);
  const said = useRef<string[]>([]);
  const cur = useRef(0);
  const urls = useRef<string[]>([]);

  const stopAll = () => {
    const e = ear.current;
    ear.current = null;
    e?.stop();
    if (rec.current?.state === "recording") rec.current.stop();
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  useEffect(
    () => () => {
      stopAll();
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  function record(i: number) {
    cur.current = i;
    setAt(i);
    setSince(Date.now());
    if (!stream.current || typeof MediaRecorder === "undefined") return;
    const r = new MediaRecorder(stream.current);
    const parts: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && parts.push(e.data);
    r.onstop = () => {
      if (!parts.length) return;
      const u = URL.createObjectURL(new Blob(parts, { type: r.mimeType || "audio/webm" }));
      urls.current.push(u);
      setClips((c) => Object.assign([...c], { [i]: u }));
    };
    r.start();
    rec.current = r;
  }

  async function start() {
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current = [];
    said.current = [];
    setClips([]);
    setDone([]);
    stream.current = (await navigator.mediaDevices?.getUserMedia({ audio: true }).catch(() => null)) ?? null;
    setMic(!!stream.current);
    if (!stream.current) toast("마이크를 쓸 수 없어서 시간만 재요");
    const Ear = earOf();
    if (stream.current && Ear) {
      const e = new Ear();
      e.lang = "ko-KR";
      e.continuous = true;
      e.interimResults = false;
      e.onresult = (h) => {
        for (let k = h.resultIndex; k < h.results.length; k++) {
          const r = h.results[k];
          if (r.isFinal) said.current[cur.current] = `${said.current[cur.current] ?? ""} ${r[0].transcript}`;
        }
      };
      e.onend = () => ear.current === e && setTimeout(() => ear.current === e && e.start(), 100); // 크롬은 조용하면 혼자 멈춘다
      e.onerror = (x) => {
        if (x.error !== "no-speech" && x.error !== "aborted") ear.current = null; // 못 쓰면 (권한, 인터넷) 시간만 잰다
      };
      try {
        e.start();
        ear.current = e;
      } catch {}
    }
    record(0);
  }

  function next() {
    if (at < 0 || at >= slides.length || since === null) return;
    const s = slides[at];
    const row: PracticeSlide = { id: s.id, sec: (Date.now() - since) / 1000, goal: goals.get(s.id) ?? 0, said: ear.current ? (said.current[at] ?? "").trim() : null };
    const list = [...done, row];
    setDone(list);
    if (rec.current?.state === "recording") rec.current.stop();
    if (at + 1 < slides.length) return record(at + 1);
    stopAll();
    setSince(null);
    setAt(slides.length);
    setRuns(keepRun(docId, summarize(list)));
  }
  const nextRef = useRef(next);
  nextRef.current = next;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        nextRef.current();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const close = () => (stopAll(), onClose());

  if (at < 0) {
    const last = pastRuns(docId)[0];
    return (
      <Sheet title="녹음하며 연습하기" onClose={close}>
        <div className="rec">
          <p className="rec-goal">
            <b>{slides.length}장</b> / 목표 {sayTime(goal)}
          </p>
          {last && <p className="ui-meta">지난번 {sayTime(last.total)}</p>}
          <button type="button" className="btn btn-primary rec-big" onClick={start} autoFocus>
            녹음 시작
          </button>
        </div>
      </Sheet>
    );
  }

  if (at < slides.length) {
    const s = slides[at];
    const mine = goals.get(s.id) ?? 0;
    return (
      <Sheet title={`${at + 1} / ${slides.length}장`} onClose={close}>
        <div className="rec">
          <p className={`rec-clock${seconds > mine + Math.max(5, mine * 0.15) ? " is-over" : ""}`} aria-live="off">
            {mic && <i className="rec-dot" aria-label="녹음 중" />}
            <b>{clock(seconds)}</b> / {clock(mine)}
            {s.who && <span className="ui-meta">{s.who}</span>}
          </p>
          <h3 className="rec-title">{s.title || `${at + 1}장`}</h3>
          <p className="rec-script">{s.script || "대본 없음"}</p>
          <button type="button" className="btn btn-primary rec-big" onClick={next}>
            {at === slides.length - 1 ? "끝내기" : "다음 장"}
          </button>
        </div>
      </Sheet>
    );
  }

  const run = runs[0];
  const before = runs[1];
  return (
    <Sheet title="연습 결과" onClose={close} wide>
      <div className="rec rec-report">
        {run && (
          <p className="rec-goal">
            <b>{sayTime(run.total)}</b> / 목표 {sayTime(run.goal)}
            <span className={`ui-pill ${timeWord(run.total, run.goal) === "맞아요" ? "is-ok" : "is-red"}`}>{timeWord(run.total, run.goal)}</span>
          </p>
        )}
        {run?.spm != null && (
          <p className="ui-meta">
            1분에 {run.spm}음절, {paceWord(run.spm)}
            {run.fillers ? `. 군말 ${run.fillers}번` : ". 군말 없음"}
          </p>
        )}
        {before && run && before.total !== run.total && <p className="ui-meta">지난번보다 {sayTime(Math.abs(before.total - run.total))} {run.total < before.total ? "짧아요" : "길어요"}</p>}
        {run?.spm == null && mic && <p className="ui-meta">빠르기는 크롬에서 재요</p>}
        <ol className="ui-list rec-list">
          {done.map((d, i) => {
            const t = timeWord(d.sec, d.goal);
            const f = d.said === null ? null : fillersOf(d.said);
            const spm = d.said ? paceOf(syllablesOf(d.said), d.sec) : 0;
            return (
              <li key={d.id} className="ui-row">
                <span className="ui-row-main">
                  <span className="ui-row-title">
                    {i + 1}. {slides[i]?.title || `${i + 1}장`}
                  </span>
                  <span className="ui-meta">
                    {sayTime(d.sec)} / {sayTime(d.goal)}
                    {spm > 0 && `, 1분에 ${spm}음절 ${paceWord(spm)}`}
                    {f && fillerCount(f) > 0 && `, ${fillerText(f)}`}
                  </span>
                  {clips[i] && <audio controls preload="metadata" src={clips[i]} aria-label={`${i + 1}장 다시 듣기`} />}
                </span>
                <span className={`ui-pill ${t === "맞아요" ? "is-ok" : t === "길어요" ? "is-red" : ""}`}>{t}</span>
              </li>
            );
          })}
        </ol>
        <div className="row">
          <button type="button" className="btn" onClick={start}>
            다시 하기
          </button>
          <button type="button" className="btn btn-primary" onClick={close}>
            닫기
          </button>
        </div>
      </div>
    </Sheet>
  );
}
