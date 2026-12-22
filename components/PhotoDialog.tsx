"use client";

import { useEffect, useState } from "react";
import Sheet from "./Sheet";
import { photoName, photoText, type Photo } from "@/lib/blocks";

const IMAGE = /\.(png|jpe?g|webp|gif)$/i;
export const photoUrl = (docId: number, name: string) => `/api/docs/${docId}/photo?name=${encodeURIComponent(name)}`;

/** 사진을 줄이고 다시 저장한다. 휴대폰 사진에 든 찍은 곳(위치) 정보도 이때 빠진다 */
async function shrink(file: File): Promise<Blob> {
  const pic = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1600 / Math.max(pic.width, pic.height));
  const c = document.createElement("canvas");
  c.width = Math.round(pic.width * k);
  c.height = Math.round(pic.height * k);
  const ctx = c.getContext("2d")!;
  const png = file.type === "image/png" && file.size < 2_000_000;
  if (!png) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.drawImage(pic, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error())), png ? "image/png" : "image/jpeg", 0.86));
}

export default function PhotoDialog({ docId, teamId, start, onSave, onRemove, onClose }: {
  docId: number;
  teamId: number;
  start: Photo | null;
  onSave: (text: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [names, setNames] = useState<string[]>([]);
  const [name, setName] = useState(start?.name ?? "");
  const [file, setFile] = useState<{ file: File; url: string } | null>(null);
  const [title, setTitle] = useState(start?.title ?? "");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/teams/${teamId}/files`)
      .then((r) => r.json())
      .then((d) => setNames([...new Set<string>((d.files ?? []).map((f: { name: string }) => f.name).filter((n: string) => IMAGE.test(n)))]))
      .catch(() => {});
  }, [teamId]);
  useEffect(() => () => void (file && URL.revokeObjectURL(file.url)), [file]);

  function choose(f: File | undefined) {
    if (!f) return;
    setMsg("");
    setFile({ file: f, url: URL.createObjectURL(f) });
    setName("");
  }

  async function save() {
    if (!file) return onSave(photoText(name, title));
    setBusy(true);
    setMsg("올리는 중…");
    try {
      const small = await shrink(file.file).catch(() => null);
      if (!small) throw new Error("이 사진은 이 브라우저에서 열 수 없어요. 화면을 캡처하거나 JPG로 바꿔서 올려 주세요.");
      const ext = small.type === "image/png" ? "png" : "jpg";
      let to = photoName(title || file.file.name.replace(/\.[^.]+$/, ""), ext);
      for (let i = 2; names.includes(to); i++) to = photoName(`${title || "사진"} ${i}`, ext);
      const form = new FormData();
      form.append("file", new File([small], to, { type: small.type }));
      const res = await fetch(`/api/teams/${teamId}/files`, { method: "POST", body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "올리지 못했어요. 다시 해 주세요.");
      onSave(photoText(to, title));
    } catch (e) {
      setMsg((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Sheet title={start ? "사진 바꾸기" : "사진 넣기"} onClose={onClose}>
      <label className="dropzone" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); choose(e.dataTransfer.files[0]); }}>
        <input type="file" accept="image/*" aria-label="사진 고르기" className="sr-only" onChange={(e) => choose(e.currentTarget.files?.[0])} />
        {file || name ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="photo-now" src={file?.url ?? photoUrl(docId, name)} alt="고른 사진" />
        ) : (
          <span className="dz-icon" aria-hidden>+</span>
        )}
        <span>
          <b>{file || name ? "다른 사진으로 바꾸기" : "사진 찍거나 고르기"}</b>
          <small>줄여서 자료실에 올려요. 찍은 곳 정보는 지워요</small>
        </span>
      </label>
      {names.length > 0 && (
        <>
          <h3>자료실에 있는 사진</h3>
          <div className="photo-pick">
            {names.slice(0, 24).map((n) => (
              <button key={n} type="button" aria-pressed={!file && n === name} title={n} onClick={() => { setFile(null); setName(n); if (!title) setTitle(n.replace(/\.[^.]+$/, "")); }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoUrl(docId, n)} alt={n} loading="lazy" />
              </button>
            ))}
          </div>
        </>
      )}
      <label>
        사진 설명
        <input value={title} maxLength={100} placeholder="예: 감자에 전극을 꽂은 모습 (5월 12일)" onChange={(e) => setTitle(e.target.value)} />
      </label>
      {msg && <p role="status">{msg}</p>}
      <div className="row sheet-foot">
        {start && <button type="button" className="btn-danger" onClick={onRemove}>글에서 빼기</button>}
        <span className="spacer" />
        <button type="button" className="btn-primary" disabled={busy || !(file || name)} onClick={save}>{start ? "고치기" : "글에 넣기"}</button>
      </div>
    </Sheet>
  );
}
