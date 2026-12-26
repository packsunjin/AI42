"use client";

import { useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import Sheet from "./Sheet";
import ChartCanvas from "./ChartCanvas";
import { addMean, chartData, CHARTS, numberCols, plot, suggest, tableText, type Chart, type ChartKind, type Table } from "@/lib/blocks";
import { pastedRows } from "@/lib/pasteTable";
import { chartAlt, sayTable } from "@/lib/tableSay";
import type { Tone } from "@/lib/tone";

const EMPTY = () => Array.from({ length: 4 }, () => ["", "", ""]);

/** 표 만들고 고치기. 엑셀이나 한글에서 복사한 표를 칸에 붙이면 칸마다 들어간다 */
export default function TableDialog({ start, tone, onSave, onRemove, onClose }: {
  start: Table | null;
  tone: Tone;
  onSave: (text: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(start?.title ?? "");
  const [rows, setRows] = useState<string[][]>(() => start?.rows ?? EMPTY());
  const [chart, setChart] = useState<Chart | null>(start?.charts[0] ?? null);
  const [said, setSaid] = useState<string[]>([]);
  const grid = useRef<HTMLTableElement>(null);
  const width = rows[0].length;

  const filled = useMemo(() => rows.filter((r, i) => !i || r.some((c) => c.trim())), [rows]);
  const data = useMemo(() => chartData({ rows: filled }, chart ?? { cols: [] }), [filled, chart]);
  const lines = useMemo(() => sayTable({ title, rows: filled }, chart ?? undefined, tone), [title, filled, chart, tone]);
  const names = useMemo(() => {
    const p = plot(filled);
    return numberCols(p).map((i) => p[0][i]).filter(Boolean);
  }, [filled]);
  const fit = data ? suggest(filled) : null;
  const ready = filled.length > 1 && filled[0].some((c) => c.trim());

  const set = (r: number, c: number, v: string) => setRows((x) => x.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? v : cell)) : row)));
  const focus = (r: number, c: number) => setTimeout(() => grid.current?.querySelector<HTMLInputElement>(`[data-at="${r}-${c}"]`)?.focus());
  const addRow = () => setRows((x) => [...x, Array(width).fill("")]);

  function onKey(e: React.KeyboardEvent, r: number, c: number) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      if (r === rows.length - 1) {
        if (e.key === "ArrowDown") return;
        addRow();
      }
      focus(r + 1, c);
    } else if (e.key === "ArrowUp" && r > 0) {
      e.preventDefault();
      focus(r - 1, c);
    }
  }
  function onPaste(e: React.ClipboardEvent, r: number, c: number) {
    const got = pastedRows(e.clipboardData);
    if (!got) return;
    e.preventDefault();
    setRows((x) => {
      const h = Math.max(x.length, r + got.length);
      const w = Math.max(width, c + got[0].length);
      return Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => got[i - r]?.[j - c] ?? x[i]?.[j] ?? ""));
    });
  }
  const pick = (kind: ChartKind | null) => setChart(kind ? { kind, cols: chart?.cols ?? [], title: chart?.title ?? "" } : null);
  function pickCol(name: string) {
    if (!chart) return;
    const now = chart.cols.length ? chart.cols : (data?.series.map((s) => s.name) ?? []);
    const cols = now.includes(name) ? now.filter((n) => n !== name) : names.filter((n) => n === name || now.includes(n));
    if (cols.length) setChart({ ...chart, cols });
  }
  function save() {
    const text = tableText({ title, rows: filled, charts: chart && data ? [chart, ...(start?.charts.slice(1) ?? [])] : [] });
    onSave([text, ...said.filter((s) => lines.includes(s))].join("\n"));
  }

  return (
    <Sheet title={start ? "표 고치기" : "표 만들기"} onClose={onClose} wide>
      <label>
        표 제목
        <input value={title} maxLength={100} placeholder="예: 소금물 농도에 따른 발아율" onChange={(e) => setTitle(e.target.value)} />
      </label>
      <p className="muted">엑셀, 구글 시트, 한글에서 복사한 표를 칸에 붙이면 칸마다 들어가요. 단위는 첫 줄에 괄호로 적어요.</p>
      <div className="grid-scroll">
        <table className="table-grid" ref={grid}>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>
                    <input
                      data-at={`${r}-${c}`}
                      aria-label={`${r + 1}줄 ${c + 1}칸`}
                      value={cell}
                      placeholder={r === 0 ? ["예: 농도(%)", "예: 발아율(%)"][c] ?? "이름(단위)" : ""}
                      inputMode={r > 0 && c > 0 && cell === "" ? "decimal" : "text"}
                      enterKeyHint="next"
                      autoComplete="off"
                      onChange={(e) => set(r, c, e.target.value.replace(/[\t\n]/g, " "))}
                      onKeyDown={(e) => onKey(e, r, c)}
                      onPaste={(e) => onPaste(e, r, c)}
                    />
                    {r === 0 && width > 1 && (
                      <button type="button" className="grid-x" tabIndex={-1} aria-label={`${c + 1}칸 지우기`} onClick={() => setRows(rows.map((x) => x.filter((_, j) => j !== c)))}>
                        <X size={13} />
                      </button>
                    )}
                  </td>
                ))}
                <td className="grid-end">
                  {r > 0 && rows.length > 2 && (
                    <button type="button" className="grid-x" tabIndex={-1} aria-label={`${r + 1}줄 지우기`} onClick={() => setRows(rows.filter((_, i) => i !== r))}>
                      <X size={13} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row">
        <button type="button" className="btn-sm" onClick={addRow}>줄 추가</button>
        <button type="button" className="btn-sm" onClick={() => setRows(rows.map((r) => [...r, ""]))}>칸 추가</button>
        <button type="button" className="btn-sm" disabled={addMean(filled) === filled} onClick={() => setRows(addMean(filled))}>평균 칸 넣기</button>
      </div>

      <h3>그래프</h3>
      {!data ? (
        <p className="muted">숫자를 적으면 그래프로 그릴 수 있어요.</p>
      ) : (
        <>
          <div className="seg" role="radiogroup" aria-label="그래프 모양">
            {[null, ...CHARTS].map((k) => (
              <button key={k ?? "x"} type="button" role="radio" aria-checked={(chart?.kind ?? null) === k} onClick={() => pick(k)}>
                {k ?? "없음"}
              </button>
            ))}
          </div>
          <p className="muted">이 표에는 {fit} 그래프가 어울려요.{fit === "꺾은선" ? " 순서대로 바뀌는 값이라서요." : fit === "띠" ? " 다 더하면 100%라서요." : " 서로 견주는 값이라서요."}</p>
          {chart && (
            <>
              {names.length > 1 && chart.kind !== "원" && (
                <div className="row">
                  {names.map((n) => (
                    <label key={n} className="tick">
                      <input type="checkbox" checked={data.series.some((s) => s.name === n)} onChange={() => pickCol(n)} /> {n}
                    </label>
                  ))}
                </div>
              )}
              <div className="chart-box"><ChartCanvas data={data} kind={chart.kind} alt={chartAlt({ title, rows: filled }, chart)} /></div>
              <label>
                그래프 제목
                <input value={chart.title} maxLength={100} placeholder={title || "예: 농도가 진할수록 싹이 덜 텄다"} onChange={(e) => setChart({ ...chart, title: e.target.value })} />
              </label>
            </>
          )}
        </>
      )}

      {lines.length > 0 && (
        <>
          <h3>표 아래에 넣을 문장</h3>
          <p className="muted">표에 있는 숫자로만 만들었어요. 왜 그렇게 나왔는지는 직접 써야 해요.</p>
          {lines.map((s) => (
            <label key={s} className="tick">
              <input type="checkbox" checked={said.includes(s)} onChange={() => setSaid(said.includes(s) ? said.filter((x) => x !== s) : [...said, s])} /> {s}
            </label>
          ))}
        </>
      )}
      <div className="row sheet-foot">
        {start && <button type="button" className="btn-danger" onClick={onRemove}>표 빼기</button>}
        <span className="spacer" />
        <button type="button" className="btn-primary" disabled={!ready} onClick={save}>{start ? "고치기" : "글에 넣기"}</button>
      </div>
    </Sheet>
  );
}
