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
    <section>
      <h2>자료실</h2>
      {!readOnly && (
        <p>
          <input type="file" multiple aria-label="파일 올리기" onChange={(e) => upload(e.currentTarget)} /> (최대 20MB){" "}
          {status}
        </p>
      )}
      {files.length === 0 ? (
        <p>올린 파일이 없어요.</p>
      ) : (
        <ul>
          {files.map((f) => (
            <li key={f.id}>
              <a href={`/api/files/${f.id}`} download={f.name}>
                {f.name}
              </a>{" "}
              — {f.uploader_name}, {Math.ceil(f.size / 1024)}KB, <Time value={f.created_at} />{" "}
              {!readOnly && (f.uploader_id === meId || isOwner) && (
                <button type="button" onClick={() => remove(f)}>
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
