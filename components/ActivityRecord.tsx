"use client";

import { useEffect, useMemo, useState } from "react";
import { checkRecord, countText } from "@/lib/neis";
import { AREAS, AREA_LIMIT, AREA_NAME, buildDraft, holes, limitBytes, type Activity, type Area } from "@/lib/activityText";
import { deleteAct, saveAct } from "@/app/record/activity/actions";
import CopyButton from "./CopyButton";
import { toast } from "./Toast";
import { isDemoReply } from "./Demo";

type Form = { id: number; day: string; area: Area; what: string; role: string; learned: string };
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const blank = (area: Area = "자율"): Form => ({ id: 0, day: today(), area, what: "", role: "", learned: "" });
const OFF = "activity:off"; // 초안에서 뺀 활동 (이 기기)

/** 창체 기록: 위는 적는 칸, 아래는 영역마다 고른 활동으로 짓는 특기사항 초안 */
export default function ActivityRecord({ acts: first, career }: { acts: Activity[]; career: string }) {
  const [acts, setActs] = useState(first);
  const [f, setF] = useState<Form>(() => blank());
  const [busy, setBusy] = useState(false);
  const [area, setArea] = useState<Area>(() => first[0]?.area ?? "자율");
  const [off, setOff] = useState<number[]>([]);
  const [ham, setHam] = useState(true);
  const set = (k: keyof Form, v: string) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(OFF) ?? "[]");
      if (Array.isArray(v)) setOff(v.filter((n) => typeof n === "number"));
    } catch {}
  }, []);
  const putOff = (v: number[]) => {
    setOff(v);
    try {
      localStorage.setItem(OFF, JSON.stringify(v));
    } catch {}
  };

  const inArea = acts.filter((a) => a.area === area).sort((x, y) => x.day.localeCompare(y.day) || x.id - y.id);
  const picked = inArea.filter((a) => !off.includes(a.id));
  const res = useMemo(() => buildDraft(picked, area, career, ham), [picked.map((a) => `${a.id}${a.day}${a.what}${a.role}${a.learned}`).join("|"), area, career, ham]); // eslint-disable-line react-hooks/exhaustive-deps
  const flags = checkRecord(res.text);
  const h = holes(picked);
  const lim = limitBytes(area);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.what.trim()) return toast("한 일을 적어 주세요", "error");
    setBusy(true);
    const r = await saveAct({ ...f }).catch(() => null);
    setBusy(false);
    if (isDemoReply(r)) return;
    if (!r) return toast("저장하지 못했어요", "error");
    setActs(r);
    setArea(f.area);
    toast(f.id ? "고쳤어요" : "저장했어요");
    setF(blank(f.area));
  }
  async function remove(a: Activity) {
    if (!confirm("이 활동을 지울까요?")) return;
    const r = await deleteAct(a.id).catch(() => null);
    if (isDemoReply(r)) return;
    if (!r) return toast("지우지 못했어요", "error");
    setActs(r);
    if (f.id === a.id) setF(blank(f.area));
    toast("지웠어요");
  }
  function edit(a: Activity) {
    setF({ ...a });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="fit">
      <form className="ui-sheet act-form" onSubmit={save} aria-label="활동 적기">
        <div className="act-wide">
          <span className="act-label">영역</span>
          <span className="fit-limits" role="group" aria-label="영역">
            {AREAS.map((a) => (
              <button key={a} type="button" className="btn-sm" aria-pressed={f.area === a} onClick={() => set("area", a)}>
                {AREA_NAME[a]}
              </button>
            ))}
          </span>
        </div>
        <label>
          날짜
          <input type="date" value={f.day} onChange={(e) => set("day", e.target.value)} />
        </label>
        <label>
          내가 맡은 것
          <input value={f.role} onChange={(e) => set("role", e.target.value)} maxLength={200} placeholder="자료 조사와 발표" />
        </label>
        <label className="act-wide">
          한 일
          <textarea value={f.what} onChange={(e) => set("what", e.target.value)} maxLength={600} rows={2} required placeholder="학급 회의에서 급식 잔반 줄이기 캠페인을 제안하고 2주 동안 잔반량을 기록했다." />
        </label>
        <label className="act-wide">
          배운 것, 바뀐 생각
          <textarea value={f.learned} onChange={(e) => set("learned", e.target.value)} maxLength={400} rows={2} placeholder="작은 습관도 수치로 보여 주면 친구들이 움직인다는 것을 알게 되었다." />
        </label>
        <div className="act-wide act-end">
          <button type="submit" disabled={busy}>
            {f.id ? "고친 것 저장" : "저장"}
          </button>
          {f.id > 0 && (
            <button type="button" onClick={() => setF(blank(f.area))}>
              그만 고치기
            </button>
          )}
        </div>
      </form>

      <section className="ui-sheet fit-top" aria-label="초안 영역">
        <span className="fit-limits" role="group" aria-label="초안 영역">
          {AREAS.map((a) => (
            <button key={a} type="button" className="btn-sm" aria-pressed={area === a} onClick={() => setArea(a)}>
              {AREA_NAME[a]} {acts.filter((x) => x.area === a).length}
            </button>
          ))}
        </span>
        <label className="fit-ham">
          <span className="tap-box"><input type="checkbox" checked={ham} onChange={(e) => setHam(e.target.checked)} /></span> 말끝 &apos;~함&apos;으로
        </label>
      </section>

      <section className="ui-sheet">
        <h2 className="fit-h">
          활동 {picked.length}/{inArea.length}
        </h2>
        {inArea.length === 0 ? (
          <p className="ui-empty">아직 적은 활동이 없어요</p>
        ) : (
          <ol className="fit-list">
            {inArea.map((a) => {
              const on = !off.includes(a.id);
              return (
                <li key={a.id} className="fit-piece" data-on={on || undefined} data-id={a.id}>
                  <label className="fit-pick">
                    <span className="tap-box"><input type="checkbox" checked={on} onChange={() => putOff(on ? [...off, a.id] : off.filter((x) => x !== a.id))} aria-label={`${a.day} 초안에 넣기`} /></span>
                    <span>
                      <span className="ui-meta">{a.day}</span>
                      <span className="fit-text">{a.what}</span>
                      {a.role && (
                        <span className="act-sub">
                          <b>맡은 것</b> {a.role}
                        </span>
                      )}
                      {a.learned && (
                        <span className="act-sub">
                          <b>배운 것</b> {a.learned}
                        </span>
                      )}
                    </span>
                  </label>
                  <span className="act-acts">
                    <button type="button" className="btn-sm" onClick={() => edit(a)}>
                      고치기
                    </button>
                    <button type="button" className="btn-sm btn-danger" onClick={() => remove(a)}>
                      지우기
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section className="ui-sheet fit-out" aria-label="특기사항 초안">
        <h2 className="fit-h">
          {AREA_NAME[area]} 특기사항{" "}
          <output className="fit-count" data-over={res.over || undefined} aria-label="바이트">
            {res.bytes}/{lim}바이트
          </output>
        </h2>
        <p className="fit-draft">{res.text || "활동을 적어요"}</p>
        <p className="ui-meta">
          {countText(res.text).chars}자, 한도 {AREA_LIMIT[area]}자
          {res.raw > lim ? `, 원래 ${res.raw}바이트` : ""}
        </p>
        {picked.length > 0 && (h.role || h.learned || h.numbers) > 0 && (
          <ul className="act-holes">
            {h.role > 0 && <li>맡은 것이 빈 활동 {h.role}개</li>}
            {h.learned > 0 && <li>배운 것이 빈 활동 {h.learned}개</li>}
            {h.numbers > 0 && <li>수치가 없는 활동 {h.numbers}개</li>}
          </ul>
        )}
        {flags.length > 0 && (
          <ul className="fit-flags">
            {flags.map((x, k) => (
              <li key={k}>
                <b>{x.text}</b> {x.why}
              </li>
            ))}
          </ul>
        )}
        {res.cut.length > 0 && (
          <details className="fit-cut">
            <summary>뺀 말 {res.cut.length}곳</summary>
            <ul>
              {res.cut.map((c, k) => (
                <li key={k}>{c}</li>
              ))}
            </ul>
          </details>
        )}
        {res.text && <CopyButton text={res.text} label="복사" />}
      </section>
    </div>
  );
}
