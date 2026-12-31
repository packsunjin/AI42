"use client";

import { useSyncExternalStore } from "react";
import { countText } from "@/lib/neis";
import { fileName, saveFile } from "@/lib/saveFile";
import { toast } from "@/components/Toast";

type Slot = { id: string; name: string };
type Row = { id: number; title: string; subject: string; start: Record<string, string> };

/** 활동 요약 화면(SummarySheet)에서 이 기기에 남긴 글 */
function saved(docId: number): Record<string, string> | null {
  try {
    return JSON.parse(localStorage.getItem(`summary:${docId}`) ?? "null")?.v ?? null;
  } catch {
    return null;
  }
}

const noop = () => () => {};

/** 활동 요약을 고쳐 썼는지 */
export function Written({ docId }: { docId: number }) {
  // 화면을 옮겨 올 때도 첫 그림부터 바로 (서버 그림은 null)
  const w = useSyncExternalStore(
    noop,
    () => Boolean(saved(docId)),
    () => null,
  );
  return <>{w === null ? "활동 요약" : w ? "고쳐 씀" : "처음 그대로"}</>;
}

/** 모든 보고서의 활동 요약을 과목별로 한 .txt 로 */
export function Gather({ name, slots, rows }: { name: string; slots: Slot[]; rows: Row[] }) {
  const build = () => {
    const subjects = [...new Set(rows.map((r) => r.subject))];
    const out = [`[활동 요약 모음] ${name}`];
    for (const s of subjects) {
      out.push("", `[${s}]`);
      for (const r of rows.filter((x) => x.subject === s)) {
        const v = { ...r.start, ...(saved(r.id) ?? {}) };
        const text = slots
          .map((sl) => (v[sl.id] ?? "").trim())
          .filter(Boolean)
          .join(" ");
        const { chars, bytes } = countText(text);
        out.push("", `${r.title} (${chars}자 ${bytes}바이트)`, text || "(비어 있음)");
      }
    }
    return out.join("\n") + "\n";
  };
  return (
    <p>
      <button
        type="button"
        className="btn-sm"
        onClick={() => saveFile(new Blob([build()], { type: "text/plain;charset=utf-8" }), fileName(`활동 요약 모음 ${name}`, "txt")).catch((e) => toast(String(e.message ?? e), "error"))}
      >
        활동 요약 모두 .txt 받기
      </button>
    </p>
  );
}
