"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { clock } from "@/lib/measure";
import { toast } from "./Toast";

type Run = { from: number | null; acc: number; goal: number | null }; // from: 켠 때(ms), acc: 그 전까지 흐른 ms, goal: 거꾸로 셀 초
const OFF: Run = { from: null, acc: 0, goal: null };
const GOALS = [1, 3, 5, 10];

/** 일지 타이머: 그냥 재기, 또는 1·3·5·10분 거꾸로. 화면을 닫았다 열어도 이어서 (이 기기에 남긴다). 다 되면 떨림과 소리 */
export default function MeasureTimer({ docId, onPut }: { docId: number; onPut: (sec: number) => void }) {
  const key = `lab-timer-${docId}`;
  const [run, setRun] = useState<Run>(OFF);
  const [now, setNow] = useState(() => Date.now());
  const rang = useRef(false);

  useEffect(() => {
    try {
      const r = JSON.parse(localStorage.getItem(key) ?? "null");
      if (r && typeof r.acc === "number") setRun(r);
    } catch {}
  }, [key]);
  const save = (r: Run) => {
    setRun(r);
    rang.current = false;
    try {
      localStorage.setItem(key, JSON.stringify(r));
    } catch {}
  };

  const ms = run.acc + (run.from ? now - run.from : 0);
  const left = run.goal !== null ? run.goal - ms / 1000 : null;
  useEffect(() => {
    if (!run.from) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [run.from]);
  useEffect(() => {
    if (left === null || left > 0 || !run.from || rang.current) return;
    rang.current = true;
    save({ from: null, acc: run.goal! * 1000, goal: run.goal });
    navigator.vibrate?.([300, 120, 300]);
    try {
      const a = new AudioContext();
      const o = a.createOscillator();
      o.frequency.value = 880;
      o.connect(a.destination);
      o.start();
      o.stop(a.currentTime + 0.6);
    } catch {}
    toast(`${run.goal! / 60}분 됐어요`);
  });

  const going = !!run.from;
  const shown = left !== null ? clock(Math.ceil(Math.max(0, left))) : clock(ms / 1000);
  const toggle = () => (going ? save({ ...run, from: null, acc: ms }) : save({ ...run, from: Date.now() }));
  return (
    <div className="measure-timer" role="group" aria-label="타이머">
      <Timer size={18} aria-hidden />
      <time className={going ? "on" : undefined} aria-live="off" aria-label="타이머 시간">
        {shown}
      </time>
      <button type="button" className="btn btn-sm" aria-label={going ? "멈춤" : "시작"} data-tip={going ? "멈춤" : "시작"} onClick={() => (setNow(Date.now()), toggle())}>
        {going ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
      </button>
      {(ms > 0 || run.goal !== null) && (
        <button type="button" className="btn btn-sm btn-ghost" aria-label="처음으로" data-tip="처음으로" onClick={() => save(OFF)}>
          <RotateCcw size={16} aria-hidden />
        </button>
      )}
      {run.goal === null && ms >= 1000 && (
        <button type="button" className="btn btn-sm" onClick={() => onPut(Math.round(ms / 1000))}>
          시간 적기
        </button>
      )}
      {!going && ms === 0 && (
        <span className="measure-goals">
          {GOALS.map((m) => (
            <button key={m} type="button" className="btn btn-sm btn-ghost" aria-pressed={run.goal === m * 60} onClick={() => (setNow(Date.now()), save({ from: Date.now(), acc: 0, goal: m * 60 }))}>
              {m}분
            </button>
          ))}
        </span>
      )}
    </div>
  );
}
