"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Time from "./Time";

type FileItem = {
  id: number;
  name: string;
  size: number;
  uploader_id: number;
  uploader_name: string;
  created_at: string;
};

const MAX = 20 * 1024 * 1024;

function formatSize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export default function FilePanel({
  teamId,
  meId,
  isOwner,
  files,
}: {
  teamId: number;
  meId: number;
  isOwner: boolean;
  files: FileItem[];
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    setError("");
    try {
      for (const file of Array.from(list)) {
        if (file.size > MAX) throw new Error(`${file.name}: 20MB를 넘어요.`);
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(`/api/teams/${teamId}/files`, { method: "POST", body: form });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "업로드 실패");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "업로드 실패");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove(f: FileItem) {
    if (!confirm(`"${f.name}" 파일을 삭제할까요?`)) return;
    const res = await fetch(`/api/files/${f.id}`, { method: "DELETE" });
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? "삭제 실패");
    router.refresh();
  }

  return (
    <section className="card stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 style={{ margin: 0 }}>자료실</h2>
        <button type="button" className="ghost" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "올리는 중…" : "+ 업로드"}
        </button>
        <input ref={input} type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
      </div>
      {error && <p className="error">{error}</p>}
      {files.length === 0 ? (
        <p className="muted">아직 올린 파일이 없어요. (최대 20MB)</p>
      ) : (
        <ul className="list">
          {files.map((f) => (
            <li key={f.id}>
              <div style={{ minWidth: 0 }}>
                <a className="name" href={`/api/files/${f.id}`} download={f.name} title={f.name} style={{ display: "block" }}>
                  {f.name}
                </a>
                <span className="muted small">
                  {f.uploader_name} · {formatSize(f.size)} · <Time value={f.created_at} />
                </span>
              </div>
              {(f.uploader_id === meId || isOwner) && (
                <button type="button" className="link small" onClick={() => remove(f)}>삭제</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
