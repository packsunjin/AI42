"use client";

import { useState } from "react";
import HeadIcon from "./HeadIcon";
import { FolderOpen } from "lucide-react";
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
      if (file.size > MAX) return setStatus(`⚠ ${file.name}: ${maxMB}MB를 넘어요.`);
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/teams/${teamId}/files`, {
        method: "POST",
        body: form,
      });
      if (!res.ok)
        return setStatus(
          "⚠ " + ((await res.json().catch(() => ({}))).error ?? "업로드 실패"),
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
        "⚠ " + ((await res.json().catch(() => ({}))).error ?? "삭제 실패"),
      );
    router.refresh();
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2><HeadIcon icon={FolderOpen} color="#cb912f" />자료실</h2>
        <span className="badge">{files.length}개</span>
      </div>
      {!readOnly && (
        <>
          <label
            className={"dropzone" + (over ? " over" : "")}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              uploadFiles(Array.from(e.dataTransfer.files));
            }}
          >
            <input
              type="file"
              multiple
              aria-label="파일 올리기"
              className="sr-only"
              onChange={(e) => upload(e.currentTarget)}
            />
            <span className="dz-icon" aria-hidden>+</span>
            <span>
              <b>파일을 끌어다 놓거나 눌러서 올리기</b>
              <small>한 개에 {maxMB}MB까지, 여러 개 한꺼번에 돼요</small>
            </span>
          </label>
          {status && (
            <p
              className={status.startsWith("⚠") ? "" : "muted"}
              role={status.startsWith("⚠") ? "alert" : undefined}
            >
              {status}
            </p>
          )}
        </>
      )}
      {files.length === 0 ? (
        <p className="empty">올린 파일이 없어요.</p>
      ) : (
        <ul className="list">
          {files.map((f) => (
            <li key={f.id}>
              <span className="icon icon-file">
                {(f.name.split(".").pop() ?? "").slice(0, 4).toUpperCase()}
              </span>
              <div className="grow">
                <a
                  href={`/api/files/${f.id}`}
                  download={f.name}
                  className="title"
                >
                  {f.name}
                </a>
                <small>
                  {f.uploader_name}, {fmtSize(f.size)},{" "}
                  <Time value={f.created_at} />
                </small>
              </div>
              {!readOnly && (f.uploader_id === meId || isOwner) && (
                <button
                  type="button"
                  className="btn-sm btn-danger"
                  onClick={() => remove(f)}
                >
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
