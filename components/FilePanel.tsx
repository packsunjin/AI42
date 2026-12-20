"use client";

import { useState } from "react";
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
const fmtSize = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`);

export default function FilePanel({
  teamId,
  meId,
  isOwner,
  files,
  readOnly = false,
}: {
  teamId: number;
  meId: number;
  isOwner: boolean;
  files: FileItem[];
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState("");

  async function upload(input: HTMLInputElement) {
    setStatus("올리는 중…");
    for (const file of Array.from(input.files ?? [])) {
      if (file.size > MAX) return setStatus(`⚠ ${file.name}: 20MB를 넘어요.`);
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/teams/${teamId}/files`, { method: "POST", body: form });
      if (!res.ok) return setStatus("⚠ " + ((await res.json().catch(() => ({}))).error ?? "업로드 실패"));
    }
    input.value = "";
    setStatus("");
    router.refresh();
  }

  async function remove(f: FileItem) {
    if (!confirm(`"${f.name}" 파일을 삭제할까요?`)) return;
    const res = await fetch(`/api/files/${f.id}`, { method: "DELETE" });
    if (!res.ok) setStatus("⚠ " + ((await res.json().catch(() => ({}))).error ?? "삭제 실패"));
    router.refresh();
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>자료실</h2>
        <span className="badge">{files.length}개</span>
      </div>
      {!readOnly && (
        <p>
          <input type="file" multiple aria-label="파일 올리기" onChange={(e) => upload(e.currentTarget)} />
          <small>파일을 골라 올리세요 (최대 20MB) {status}</small>
        </p>
      )}
      {files.length === 0 ? (
        <p className="empty">올린 파일이 없어요.</p>
      ) : (
        <ul className="list">
          {files.map((f) => (
            <li key={f.id}>
              <span className="icon icon-file">{(f.name.split(".").pop() ?? "").slice(0, 4).toUpperCase()}</span>
              <div className="grow">
                <a href={`/api/files/${f.id}`} download={f.name} className="title">
                  {f.name}
                </a>
                <small>
                  {f.uploader_name} · {fmtSize(f.size)} · <Time value={f.created_at} />
                </small>
              </div>
              {!readOnly && (f.uploader_id === meId || isOwner) && (
                <button type="button" className="btn-sm btn-danger" onClick={() => remove(f)}>
                  삭제
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
