"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import Time from "./Time";

type FileItem = {
  id: number;
  name: string;
  size: number;
  uploader_id: number;
  uploader_name: string;
  created_at: string;
};

const fmtSize = (n: number) =>
  n < 1024 * 1024
    ? `${Math.ceil(n / 1024)}KB`
    : `${(n / 1024 / 1024).toFixed(1)}MB`;

export default function FilePanel({
  teamId,
  meId,
  isOwner,
  files,
  readOnly = false,
  maxMB = 20,
}: {
  teamId: number;
  meId: number;
  isOwner: boolean;
  files: FileItem[];
  readOnly?: boolean;
  maxMB?: number;
}) {
  const MAX = maxMB * 1024 * 1024;
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [over, setOver] = useState(false);

  async function upload(input: HTMLInputElement) {
    await uploadFiles(Array.from(input.files ?? []));
    input.value = "";
  }

  async function uploadFiles(list: File[]) {
    if (list.length === 0) return;
    setStatus("올리는 중…");
    for (const file of list) {
      if (file.size > MAX) return setStatus(`${file.name}: ${maxMB}MB까지 올릴 수 있어요.`);
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/teams/${teamId}/files`, {
        method: "POST",
        body: form,
      });
      if (!res.ok)
        return setStatus(
          (await res.json().catch(() => ({}))).error ?? "올리지 못했어요.",
        );
    }
    setStatus("");
    router.refresh();
  }

  async function remove(f: FileItem) {
    if (!confirm(`"${f.name}" 파일을 삭제할까요?`)) return;
    const res = await fetch(`/api/files/${f.id}`, { method: "DELETE" });
    if (!res.ok)
      setStatus(
        (await res.json().catch(() => ({}))).error ?? "지우지 못했어요.",
      );
    router.refresh();
  }

  return (
    <section
      className={"ui-sheet file-sheet" + (over ? " over" : "")}
      aria-labelledby="files-h"
      onDragOver={readOnly ? undefined : (e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={readOnly ? undefined : (e) => {
        e.preventDefault();
        setOver(false);
        uploadFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="ui-sheet-head">
        <h2 id="files-h">
          자료{files.length > 0 && <span className="ui-num">{files.length}</span>}
        </h2>
        {!readOnly && (
          <label className="btn btn-sm file-pick">
            <input type="file" multiple aria-label="파일 올리기" className="sr-only" onChange={(e) => upload(e.currentTarget)} />
            <Upload size={16} aria-hidden /> 올리기
          </label>
        )}
      </div>
      {status && (
        <p className="ui-meta" role={status.startsWith("올리는") ? "status" : "alert"}>
          {status}
        </p>
      )}
      {files.length === 0 ? (
        <p className="ui-empty">올린 파일이 없어요.</p>
      ) : (
        <ul className="ui-list">
          {files.map((f) => (
            <li key={f.id} className="ui-row">
              <span className="file-ext" aria-hidden>
                {(f.name.split(".").pop() ?? "").slice(0, 4).toUpperCase()}
              </span>
              <div className="ui-row-main">
                <a href={`/api/files/${f.id}`} download={f.name} className="ui-row-title">
                  {f.name}
                </a>
                <span className="ui-row-meta">
                  {f.uploader_name}, {fmtSize(f.size)}, <Time value={f.created_at} />
                </span>
              </div>
              {!readOnly && (f.uploader_id === meId || isOwner) && (
                <button type="button" className="btn-sm btn-quiet" onClick={() => remove(f)}>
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
