"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImageIcon, Repeat, X } from "lucide-react";
import { photoName, photoUrl } from "@/lib/blocks";
import { labTable, stamp, when, type LabNote } from "@/lib/labNote";
import { packTrials, shotAt, stats } from "@/lib/measure";
import { drop, newKey, offline, queue, send, waiting, type Pending } from "@/lib/measureQueue";
import { shrink } from "@/lib/shrink";
import MeasureRepeat from "./MeasureRepeat";
import MeasureTimer from "./MeasureTimer";
import { toast } from "./Toast";
import "@/app/styles/measure.css";

const UNITS = ["℃", "g", "mL", "L", "cm", "mm", "초", "분", "개", "%", "pH", "V", "mA"];

/**
 * 실험 일지 (옆 칸 "일지" 탭). 실험하면서 폰으로 한 손에: 메모 한 줄, 값과 단위, 사진. 때는 저절로 적힌다.
 * 모둠이 같이 보고, "결과 칸에 표로 넣기"로 결과 칸에 표(와 사진 줄)를 넣는다 (lib/labNote.ts)
 * 폰으로 실험: 카메라로 바로 찍기 (찍은 때가 저절로), 타이머 (MeasureTimer), 3번 재기와 평균 (MeasureRepeat),
 * 인터넷이 끊기면 이 폰에 모았다가 이어지면 보낸다 (lib/measureQueue.ts)
 */
export default function LabLog({ docId, teamId, active, readOnly, meName, onTable }: {
  docId: number;
  teamId: number;
  active: boolean; // 탭이 보일 때 불러온다
  readOnly: boolean;
  meName: string;
  onTable: (text: string) => void;
}) {
  const [notes, setNotes] = useState<LabNote[] | null>(null);
  const [memo, setMemo] = useState("");
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState("");
  const [pic, setPic] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [trials, setTrials] = useState<string[] | null>(null); // 3번 재기를 켜면 ["", "", ""]
  const [held, setHeld] = useState<Pending[]>([]); // 아직 못 보낸 줄 (이 폰에)
  const memoBox = useRef<HTMLInputElement>(null);
  const flushing = useRef(false);
  const cache = `lab-notes-${docId}`;
  const got = useCallback(
    (n: LabNote[]) => {
      setNotes(n);
      try {
        localStorage.setItem(cache, JSON.stringify(n.slice(-100)));
      } catch {}
    },
    [cache],
  );

  /** 모아 둔 줄 보내기. 끊겨 있으면 다음에 */
  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    const list = await waiting(docId);
    let sent = 0;
    for (const p of list) {
      try {
        const j = await send(p, true);
        await drop(p.key);
        got(j.notes as LabNote[]);
        sent++;
      } catch (err) {
        if (offline(err)) break;
        toast((err as Error).message, "error");
        break;
      }
    }
    setHeld(await waiting(docId));
    if (sent) toast(`이 폰에 모아 둔 ${sent}줄을 보냈어요`);
    flushing.current = false;
  }, [docId, got]);
  useEffect(() => {
    if (readOnly) return;
    waiting(docId).then(setHeld);
    const on = () => void flush();
    window.addEventListener("online", on);
    return () => window.removeEventListener("online", on);
  }, [docId, flush, readOnly]);

  useEffect(() => {
    try {
      setUnit(localStorage.getItem("lab-unit") ?? "");
    } catch {}
  }, []);
  useEffect(() => {
    if (!active) return;
    fetch(`/api/docs/${docId}/lab`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && got(j.notes))
      .catch(() => {
        try {
          setNotes((n) => n ?? JSON.parse(localStorage.getItem(cache) ?? "[]")); // 끊겼으면 전에 본 것
        } catch {}
      });
    if (!readOnly) void flush();
  }, [active, docId, got, cache, flush, readOnly]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const many = trials ? packTrials(trials) : "";
    if (trials && trials.some((t) => t.trim()) && !stats(trials)) return toast("두 번부터 적어 주세요. 평균을 내요.", "error");
    if (busy || (!memo.trim() && !value.trim() && !many && !pic)) return memoBox.current?.focus();
    setBusy(true);
    let p: Pending | null = null;
    try {
      const at = stamp(pic ? shotAt(pic.lastModified) : new Date());
      p = { key: newKey(), docId, teamId, body: { at, memo, value: trials ? "" : value, unit, trials: many } };
      if (pic) {
        const small = await shrink(pic).catch(() => null);
        if (!small) throw new Error("이 사진은 열 수 없어요. JPG로 바꿔서 올려 주세요.");
        const ext = small.type === "image/png" ? "png" : "jpg";
        p.photo = { name: photoName(`일지 ${at.replace(/\D/g, "").slice(2)}${Math.random().toString(36).slice(2, 5)}`, ext), blob: small };
      }
      try {
        got((await send(p)).notes as LabNote[]);
      } catch (err) {
        if (!offline(err)) throw err;
        await queue(p);
        setHeld(await waiting(docId));
        toast("인터넷이 끊겨서 이 폰에 모아 뒀어요. 이어지면 보내요");
      }
      setMemo("");
      setValue("");
      setPic(null);
      if (trials) setTrials(trials.map(() => ""));
      try {
        if (unit.trim()) localStorage.setItem("lab-unit", unit.trim());
      } catch {}
      memoBox.current?.focus();
    } catch (err) {
      toast((err as Error).message, "error");
    }
    setBusy(false);
  }

  /** 타이머에서 "시간 적기": 값 칸에 초로 */
  function putTime(sec: number) {
    setTrials(null);
    setValue(String(sec));
    setUnit("초");
    if (!memo.trim()) setMemo("걸린 시간");
    memoBox.current?.focus();
  }

  async function unhold(p: Pending) {
    await drop(p.key).catch(() => {});
    setHeld(await waiting(docId));
  }

  async function remove(n: LabNote) {
    const r = await fetch(`/api/docs/${docId}/lab?id=${n.id}`, { method: "DELETE" }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return toast(j?.error ?? "지우지 못했어요.", "error");
    setNotes(j.notes);
  }

  const list = [...(notes ?? [])].reverse(); // 새로 적은 것이 위에
  return (
    <section className="lab" aria-label="실험 일지">
      {!readOnly && (
        <form className="lab-form" onSubmit={add}>
          <input ref={memoBox} aria-label="메모" placeholder="한 줄 메모" value={memo} maxLength={200} enterKeyHint="send" onChange={(e) => setMemo(e.target.value)} />
          {trials && <MeasureRepeat trials={trials} unit={unit} onChange={setTrials} />}
          <div className="lab-row">
            {!trials && <input aria-label="값" placeholder="값" inputMode="decimal" value={value} maxLength={30} enterKeyHint="send" onChange={(e) => setValue(e.target.value)} />}
            <input aria-label="단위" placeholder="단위" list="lab-units" value={unit} maxLength={20} enterKeyHint="send" onChange={(e) => setUnit(e.target.value)} />
            <datalist id="lab-units">
              {UNITS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
            <button type="button" className="btn btn-sm lab-pic" aria-pressed={!!trials} data-tip="3번 재기" aria-label="3번 재기" onClick={() => (setTrials(trials ? null : ["", "", ""]), setValue(""))}>
              <Repeat size={18} aria-hidden />
            </button>
            <label className="btn btn-sm lab-pic" data-tip="찍기" aria-label="사진 찍기">
              <Camera size={18} aria-hidden />
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => setPic(e.currentTarget.files?.[0] ?? null)} />
            </label>
            <label className="btn btn-sm lab-pic" data-tip="앨범" aria-label={pic ? "사진 1장 고름" : "사진 고르기"}>
              <ImageIcon size={18} aria-hidden />
              {pic && <b>1</b>}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => setPic(e.currentTarget.files?.[0] ?? null)} />
            </label>
            <button type="submit" className="btn-sm btn-primary" disabled={busy}>
              {busy ? "적는 중…" : "적기"}
            </button>
          </div>
          {pic && (
            <small className="lab-picked">
              <PicThumb file={pic} />
              <time>{when(stamp(shotAt(pic.lastModified)))}</time>
              <button type="button" className="btn-sm btn-ghost" aria-label="사진 빼기" onClick={() => setPic(null)}>
                <X size={14} aria-hidden />
              </button>
            </small>
          )}
        </form>
      )}
      {!readOnly && <MeasureTimer docId={docId} onPut={putTime} />}
      {held.length > 0 && (
        <ol className="ui-list lab-list lab-held" aria-label="보내기 전">
          {held.map((p) => (
            <li key={p.key}>
              <time>{when(p.body.at)}</time>
              <span className="lab-memo">{p.body.memo || (p.photo ? "사진" : "")}</span>
              {(p.body.value || p.body.trials) && <b>{[p.body.trials ? stats(p.body.trials.split(","))?.mean : p.body.value, p.body.unit].filter(Boolean).join(" ")}</b>}
              <span className="ui-badge">보내기 전</span>
              <button type="button" className="btn-sm btn-ghost" aria-label="이 줄 빼기" onClick={() => unhold(p)}>
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      )}
      {notes && !notes.length && !held.length && <p className="ui-meta">아직 적은 게 없어요</p>}
      {list.length > 0 && (
        <ol className="ui-list lab-list">
          {list.map((n) => (
            <li key={n.id}>
              <time>{when(n.at)}</time>
              <span className="lab-memo">{n.memo}</span>
              {n.value && <b data-tip={n.trials ? n.trials.split(",").join(", ") : undefined}>{[n.trials ? "평균" : "", n.value, n.unit].filter(Boolean).join(" ")}</b>}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {n.photo && <img src={photoUrl(docId, n.photo)} alt={n.memo || "실험 사진"} loading="lazy" />}
              {!readOnly && n.by === meName && (
                <button type="button" className="btn-sm btn-ghost" aria-label="이 줄 지우기" onClick={() => remove(n)}>
                  <X size={14} aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      {!readOnly && list.length > 0 && (
        <button type="button" className="btn-sm" onClick={() => onTable(labTable(notes!))}>
          결과 칸에 표로 넣기
        </button>
      )}
    </section>
  );
}

/** 고른 사진 작게 */
function PicThumb({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" /> : null;
}
