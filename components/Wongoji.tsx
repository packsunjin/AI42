"use client";

import { useEffect, useRef, useState } from "react";
import { countText } from "@/lib/neis";

/*
 * 소개 페이지의 원고지 데모.
 * 네 명이 차례로 쓰고 (쓰기 시작하면 위에서 그 사람의 별이 켜지고 앞사람 별과 이어진다)
 *(칸 아래 색 = 쓴 사람), AI가 빨간펜처럼 고칠 곳을 제안하고, 모둠원이 수락한다.
 * 원고지처럼 문단 첫 칸은 비운다. 움직임 줄이기 설정이면 마지막 모습만 보여 준다.
 */
const PEOPLE = [
  { name: "민수", c: "#14c38e", x: 62, y: 104 },
  { name: "지은", c: "#ff4d8d", x: 204, y: 50 },
  { name: "유나", c: "#ffb020", x: 352, y: 92 },
  { name: "서준", c: "#5b8fff", x: 498, y: 40 },
];
const LINES = [
  { by: 0, text: "수업에서 먹이사슬을 배우고 바다 속 미세플라스틱이 궁금해졌다." },
  { by: 1, text: "비커 세 개에 같은 조건을 두고 세 번 반복 실험했다." },
  { by: 2, text: "물벼룩이 먹은 양을 표로 정리하고 까닭을 찾았다." },
  { by: 3, text: "농도가 높을수록 더 많이 먹는다는 것을 조사함." },
];
const OLD = "조사함.";
const NEW = "실험으로 확인했다.";
const COLS = 18;
const ROWS = 8;
const TYPED = LINES.reduce((n, l) => n + l.text.length, 0);
const MARK_AT = TYPED + 8; // 빨간펜 표시
const SWAP_AT = TYPED + 30; // 수락
const END = TYPED + 80;

type Cell = { ch: string; by?: number; cls?: string };

function cellsAt(step: number): { cells: Cell[]; text: string } {
  const cells: Cell[] = [];
  let left = step;
  let text = "";
  LINES.forEach((line, li) => {
    if (left <= 0 && li > 0) return;
    cells.push({ ch: "" }); // 문단 첫 칸 비우기
    let body = line.text;
    const last = li === LINES.length - 1;
    const swapped = last && step >= SWAP_AT;
    if (swapped) body = body.slice(0, -OLD.length) + NEW;
    const shown = swapped ? body : body.slice(0, Math.max(0, left));
    left -= line.text.length;
    [...shown].forEach((ch, i) => {
      const inOld = last && !swapped && step >= MARK_AT && i >= line.text.length - OLD.length;
      const inNew = swapped && i >= body.length - NEW.length;
      cells.push({ ch, by: inNew ? undefined : line.by, cls: inOld ? "struck" : inNew ? "ai" : undefined });
    });
    text += shown + "\n";
    if (cells.length % COLS) cells.push(...Array.from({ length: COLS - (cells.length % COLS) }, () => ({ ch: "" })));
  });
  while (cells.length < COLS * ROWS) cells.push({ ch: "" });
  return { cells: cells.slice(0, COLS * ROWS), text };
}

export default function Wongoji() {
  const [step, setStep] = useState(END - 1);
  const box = useRef<HTMLDivElement>(null);

  // 화면에 보일 때만 움직인다 (안 보일 때도 85ms마다 다시 그리면 느린 폰에서 첫 화면이 버벅인다)
  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t = 0;
    let begun = false;
    const io = new IntersectionObserver(([e]) => {
      clearInterval(t);
      if (!e.isIntersecting) return;
      if (!begun) setStep(0);
      begun = true;
      t = window.setInterval(() => setStep((s) => (s + 1) % END), 85);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      clearInterval(t);
    };
  }, []);

  const { cells, text } = cellsAt(step);
  const bytes = countText(text.trimEnd()).bytes;
  const caret = step < TYPED ? cells.findIndex((c, i) => !c.ch && i > 0 && cells[i - 1].ch && cells.slice(i).every((x) => !x.ch)) : -1;

  // 지금까지 쓰기 시작한 사람 수
  let from = 0;
  const lit = LINES.filter((l) => {
    const on = step > from;
    from += l.text.length;
    return on;
  }).length;

  return (
    <div className="wg" ref={box}>
      <svg viewBox="0 0 560 150" className="wg-sky" aria-hidden>
        <defs>
          {PEOPLE.map((p, i) => (
            <radialGradient key={i} id={`wg-${i}`}>
              <stop offset="0%" stopColor={p.c} stopOpacity={0.9} />
              <stop offset="35%" stopColor={p.c} stopOpacity={0.3} />
              <stop offset="100%" stopColor={p.c} stopOpacity={0} />
            </radialGradient>
          ))}
        </defs>
        {PEOPLE.slice(1).map((p, i) => (
          <line key={i} x1={PEOPLE[i].x} y1={PEOPLE[i].y} x2={p.x} y2={p.y} pathLength={1} className={lit > i + 1 ? "on" : ""} />
        ))}
        {PEOPLE.map((p, i) => (
          <g key={i} transform={`translate(${p.x} ${p.y})`} className={lit > i ? "on" : ""}>
            <circle r={44} fill={`url(#wg-${i})`} className="wg-glow" />
            <circle r={9} fill={p.c} className="wg-star" />
            <circle r={3.6} fill="#fff" className="wg-glow" />
            <text y={-20} textAnchor="middle">
              {p.name}
            </text>
          </g>
        ))}
      </svg>
      <figure className="sheet" aria-label="모둠원 네 명이 함께 쓰는 탐구 보고서 예시" style={{ margin: 0 }}>
        <div className="sheet-top">
          <b>탐구 보고서</b>
          <span>교과 세특 자료</span>
        </div>
        <div className="wongoji" style={{ "--cols": COLS } as React.CSSProperties} aria-hidden>
          {cells.map((c, i) => (
            <span
              key={i}
              className={[c.cls, i === caret ? "caret" : ""].filter(Boolean).join(" ") || undefined}
              data-by={c.by === undefined ? undefined : c.by}
              style={c.by === undefined ? undefined : ({ "--c": PEOPLE[c.by].c } as React.CSSProperties)}
            >
              {c.ch}
            </span>
          ))}
        </div>
        <div className="redpen" hidden={step < MARK_AT}>
          <span>
            <b>민수의 AI</b> <del>{OLD}</del> <ins>{NEW}</ins>
          </span>
          <span className="spacer" />
          <span className={step >= SWAP_AT ? "badge badge-ok" : "badge"}>{step >= SWAP_AT ? "지은이 수락" : "제안"}</span>
        </div>
        <figcaption className="sheet-foot">
          {PEOPLE.map((p) => (
            <span key={p.name} className="who" style={{ "--c": p.c } as React.CSSProperties}>
              <i />
              {p.name}
            </span>
          ))}
          <span className="who" style={{ "--c": "var(--ai)" } as React.CSSProperties}>
            <i />
            AI 제안
          </span>
          <span className="bytes">
            <b>{bytes.toLocaleString()}</b> / 1,500 바이트
          </span>
        </figcaption>
      </figure>
    </div>
  );
}
