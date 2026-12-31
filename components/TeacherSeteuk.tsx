"use client";

import { useEffect, useState } from "react";
import type { SeteukStudent } from "@/lib/teacherSeteukTypes";
import TeacherSeteukStudent, { finalOf, mergeSaved, startOf, type Saved } from "./TeacherSeteukStudent";
import { toast } from "./Toast";

/** 학생마다 기록 조각으로 세특 초안. 고른 것과 고친 글은 이 기기(localStorage)에 남는다 */
export default function TeacherSeteuk({ classId, students }: { classId: number; students: SeteukStudent[] }) {
  const key = (id: number) => `seteuk:${classId}:${id}`;
  const [all, setAll] = useState<Record<number, Saved>>(() => Object.fromEntries(students.map((s) => [s.id, startOf(s)])));
  useEffect(() => {
    const got: Record<number, Saved> = {};
    for (const s of students) {
      let saved: Saved | null = null;
      try {
        saved = JSON.parse(localStorage.getItem(key(s.id)) ?? "null");
      } catch {}
      got[s.id] = mergeSaved(s, saved);
    }
    setAll(got);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, students]);
  const put = (id: number, next: Saved) => {
    setAll((a) => ({ ...a, [id]: next }));
    try {
      localStorage.setItem(key(id), JSON.stringify(next));
    } catch {}
  };
  const copyAll = () => {
    // 나이스에 붙일 표: 이름, 세특 (한 학생 한 줄)
    const tsv = students.map((s) => `${s.name}\t${finalOf(s, all[s.id] ?? startOf(s)).text.replace(/[\t\r\n]+/g, " ").trim()}`).join("\n");
    navigator.clipboard.writeText(tsv).then(() => toast(`${students.length}명 복사했어요`), () => toast("복사하지 못했어요", "error"));
  };

  return (
    <>
      <div className="ui-sheet tch-bar stk-top">
        <span className="ui-meta">학생 {students.length}명</span>
        <button type="button" className="btn-sm" onClick={copyAll}>
          모두 복사 (나이스 표)
        </button>
      </div>
      {students.map((s) => (
        <TeacherSeteukStudent key={s.id} s={s} st={all[s.id] ?? startOf(s)} put={(n) => put(s.id, n)} />
      ))}
    </>
  );
}
