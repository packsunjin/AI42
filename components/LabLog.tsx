"use client";

import { useEffect, useRef, useState } from "react";
import { ImageIcon, X } from "lucide-react";
import { photoName, photoUrl } from "@/lib/blocks";
import { labTable, stamp, when, type LabNote } from "@/lib/labNote";
import { shrink } from "@/lib/shrink";
import { toast } from "./Toast";

const UNITS = ["℃", "g", "mL", "L", "cm", "mm", "초", "분", "개", "%", "pH", "V", "mA"];

/**
 * 실험 일지 (옆 칸 "일지" 탭). 실험하면서 폰으로 한 손에: 메모 한 줄, 값과 단위, 사진. 때는 저절로 적힌다.
 * 모둠이 같이 보고, "결과 칸에 표로 넣기"로 결과 칸에 표(와 사진 줄)를 넣는다 (lib/labNote.ts)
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
  const memoBox = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      setUnit(localStorage.getItem("lab-unit") ?? "");
    } catch {}
  }, []);
  useEffect(() => {
    if (!active) return;
    fetch(`/api/docs/${docId}/lab`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setNotes(j.notes))
      .catch(() => {});
  }, [active, docId]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (busy || (!memo.trim() && !value.trim() && !pic)) return memoBox.current?.focus();
    setBusy(true);
    try {
      let photo = "";
      if (pic) {
        const small = await shrink(pic).catch(() => null);
        if (!small) throw new Error("이 사진은 열 수 없어요. JPG로 바꿔서 올려 주세요.");
        const ext = small.type === "image/png" ? "png" : "jpg";
        photo = photoName(`일지 ${stamp().replace(/\D/g, "").slice(2)}${Math.random().toString(36).slice(2, 5)}`, ext);
        const form = new FormData();
        form.append("file", new File([small], photo, { type: small.type }));
        const up = await fetch(`/api/teams/${teamId}/files`, { method: "POST", body: form });
        if (!up.ok) throw new Error((await up.json().catch(() => ({}))).error ?? "사진을 올리지 못했어요.");
      }
      const r = await fetch(`/api/docs/${docId}/lab`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ at: stamp(), memo, value, unit, photo }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "적지 못했어요. 다시 눌러 주세요.");
      setNotes(j.notes);
      setMemo("");
      setValue("");
      setPic(null);
      try {
        if (unit.trim()) localStorage.setItem("lab-unit", unit.trim());
      } catch {}
      memoBox.current?.focus();
    } catch (err) {
      toast((err as Error).message, "error");
    }
    setBusy(false);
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
          <div className="lab-row">
            <input aria-label="값" placeholder="값" inputMode="decimal" value={value} maxLength={30} enterKeyHint="send" onChange={(e) => setValue(e.target.value)} />
            <input aria-label="단위" placeholder="단위" list="lab-units" value={unit} maxLength={20} enterKeyHint="send" onChange={(e) => setUnit(e.target.value)} />
            <datalist id="lab-units">
              {UNITS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
            <label className="btn btn-sm lab-pic" data-tip="사진" aria-label={pic ? "사진 1장 고름" : "사진 고르기"}>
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
              {pic.name}
              <button type="button" className="btn-sm btn-ghost" aria-label="사진 빼기" onClick={() => setPic(null)}>
                <X size={14} aria-hidden />
              </button>
            </small>
          )}
        </form>
      )}
      {notes && !notes.length && <p className="ui-meta">아직 적은 게 없어요</p>}
      {list.length > 0 && (
        <ol className="ui-list lab-list">
          {list.map((n) => (
            <li key={n.id}>
              <time>{when(n.at)}</time>
              <span className="lab-memo">{n.memo}</span>
              {n.value && <b>{[n.value, n.unit].filter(Boolean).join(" ")}</b>}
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
