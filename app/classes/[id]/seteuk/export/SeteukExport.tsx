"use client";

import { useEffect, useMemo, useState } from "react";
import { countText } from "@/lib/neis";
import type { SeteukStudent } from "@/lib/teacherSeteukTypes";
import { LIMIT, finalOf, mergeSaved, startOf, type Saved } from "@/components/TeacherSeteukStudent";
import { toast } from "@/components/Toast";

type Nos = Record<number, number>;

/** 반 전체 세특 표. 고친 글은 세특 쓰기 화면처럼 이 기기(localStorage)에서 읽는다 */
export default function SeteukExport({ classId, students, numbers }: { classId: number; students: SeteukStudent[]; numbers: Nos }) {
  const [texts, setTexts] = useState<Record<number, string>>(() => Object.fromEntries(students.map((s) => [s.id, finalOf(s, startOf(s)).text])));
  const [saved, setSaved] = useState<Nos>(numbers);
  const [nos, setNos] = useState<Record<number, string>>(() => Object.fromEntries(students.map((s) => [s.id, numbers[s.id] ? String(numbers[s.id]) : ""])));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const got: Record<number, string> = {};
    for (const s of students) {
      let st: Saved | null = null;
      try {
        st = JSON.parse(localStorage.getItem(`seteuk:${classId}:${s.id}`) ?? "null");
      } catch {}
      got[s.id] = finalOf(s, mergeSaved(s, st)).text.trim();
    }
    setTexts(got);
  }, [classId, students]);

  const rows = useMemo(
    () =>
      students
        .map((s) => ({ s, no: saved[s.id] ?? null, text: texts[s.id] ?? "", n: countText(texts[s.id] ?? "") }))
        .sort((a, b) => (a.no ?? 1000) - (b.no ?? 1000) || a.s.name.localeCompare(b.s.name, "ko")),
    [students, saved, texts],
  );
  const over = rows.filter((r) => r.n.bytes > LIMIT).length;
  const dirty = students.some((s) => (nos[s.id] ?? "") !== (saved[s.id] ? String(saved[s.id]) : ""));

  const saveNos = async () => {
    const body: Record<number, number | null> = {};
    for (const s of students) {
      const v = (nos[s.id] ?? "").trim();
      if (v && !/^\d{1,2}$/.test(v)) {
        toast(`${s.name}: 번호는 1~99`, "error");
        return false;
      }
      body[s.id] = v ? Number(v) : null;
    }
    const r = await fetch(`/classes/${classId}/seteuk/export/file`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ numbers: body }) });
    if (!r.ok) {
      toast("번호를 저장하지 못했어요", "error");
      return false;
    }
    setSaved(Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null)) as Nos);
    return true;
  };
  const byName = () => {
    const sorted = [...students].sort((a, b) => a.name.localeCompare(b.name, "ko"));
    setNos(Object.fromEntries(sorted.map((s, i) => [s.id, String(i + 1)])));
  };
  const download = async (format: "csv" | "txt") => {
    setBusy(true);
    try {
      if (dirty && !(await saveNos())) return;
      const r = await fetch(`/classes/${classId}/seteuk/export/file`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ format, texts }) });
      if (!r.ok) throw new Error();
      const name = decodeURIComponent(r.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/)?.[1] ?? `seteuk.${format}`);
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(`${students.length}명 받았어요`);
    } catch {
      toast("받지 못했어요", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="ui-sheet tch-bar sx-bar">
        <span className="ui-meta">
          학생 {students.length}명{over > 0 && <span className="ui-pill is-hl sx-over">{over}명 넘음</span>}
        </span>
        <div className="sx-acts">
          <button type="button" className="btn-sm" onClick={() => download("csv")} disabled={busy}>
            엑셀(CSV) 받기
          </button>
          <button type="button" className="btn-sm" onClick={() => download("txt")} disabled={busy}>
            NEIS 붙여넣기용 받기
          </button>
        </div>
      </div>
      <section className="ui-sheet" aria-label="반 전체 세특">
        <div className="tch-bar sx-bar">
          <span className="ui-meta">번호 차례로 내보내요</span>
          <div className="sx-acts">
            <button type="button" className="btn-sm btn-ghost" onClick={byName}>
              가나다 차례로 번호
            </button>
            <button type="button" className="btn-sm" onClick={async () => (await saveNos()) && toast("번호를 저장했어요")} disabled={!dirty || busy}>
              번호 저장
            </button>
          </div>
        </div>
        <div className="acc-table">
          <table className="tch-table sx-table">
            <thead>
              <tr>
                <th>번호</th>
                <th>이름</th>
                <th>모둠</th>
                <th>세특</th>
                <th>바이트</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ s, text, n }) => (
                <tr key={s.id} data-student={s.name} data-over={n.bytes > LIMIT || undefined}>
                  <td className="sx-c-no">
                    <input
                      className="sx-no"
                      inputMode="numeric"
                      maxLength={2}
                      aria-label={`${s.name} 번호`}
                      value={nos[s.id] ?? ""}
                      onChange={(e) => setNos((x) => ({ ...x, [s.id]: e.target.value.replace(/\D/g, "") }))}
                    />
                  </td>
                  <td className="sx-c-name">{s.name}</td>
                  <td className="sx-c-team">{s.team}</td>
                  <td className="sx-text">{text || <span className="ui-meta">남긴 기록이 없어요</span>}</td>
                  <td className="sx-c-bytes">
                    <output className="fit-count" data-over={n.bytes > LIMIT || undefined} aria-label={`${s.name} 바이트`}>
                      {n.bytes.toLocaleString()}/{LIMIT.toLocaleString()}
                    </output>
                    {n.bytes > LIMIT && <div className="ui-meta">{(n.bytes - LIMIT).toLocaleString()} 넘음</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
