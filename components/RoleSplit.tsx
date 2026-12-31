"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "./Toast";
import type { RoleView, Slot } from "@/lib/roleSplit";

const STATE: Record<Slot["state"], string> = { wait: "기다리는 중", ok: "맡음", had: "맡음", no: "다른 칸 원함", plan: "" };

/** 역할 나누기: 고르게 나눈 안을 고쳐서 제안하고, 나에게 온 칸은 맡거나 다른 칸을 원한다 */
export default function RoleSplit({ docId, meId, initial }: { docId: number; meId: number; initial: RoleView }) {
  const [v, setV] = useState(initial);
  const [edit, setEdit] = useState(!initial.offered);
  const [pick, setPick] = useState<Record<string, number>>(() => planOf(initial));
  const [busy, setBusy] = useState(false);

  async function send(body: object, done: string) {
    setBusy(true);
    const r = await fetch(`/api/docs/${docId}/roles`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return toast(d?.error ?? "인터넷이 끊겼어요.", "error");
    setV(d);
    setPick(planOf(d));
    setEdit(false);
    toast(done);
  }

  const free = v.slots.filter((s) => s.state !== "had" && s.state !== "ok");
  if (!v.slots.length)
    return (
      <section className="ui-sheet">
        <p className="ui-empty">소제목이 생기면 칸을 나눌 수 있어요.</p>
      </section>
    );
  if (v.members.length < 2)
    return (
      <section className="ui-sheet">
        <p className="ui-empty">모둠원이 둘 이상이면 칸을 나눌 수 있어요.</p>
      </section>
    );

  const mine = v.slots.filter((s) => s.userId === meId && s.state === "wait");
  return (
    <section className="ui-sheet role-split" aria-labelledby="roles-h">
      <div className="ui-sheet-head">
        <h2 id="roles-h">
          칸 나누기<span className="ui-num">{v.slots.length}</span>
        </h2>
        {!edit && free.length > 0 && (
          <button type="button" className="btn btn-sm" onClick={() => setEdit(true)}>
            다시 나누기
          </button>
        )}
      </div>
      {v.never.length > 0 && <p className="ui-banner role-never">아직 결과 칸을 안 맡아 본 사람: {v.never.join(", ")}</p>}
      {mine.length > 1 && !edit && (
        <p className="ui-banner">
          <span>나에게 온 칸 {mine.length}개</span>
          <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => mine.reduce((p, s) => p.then(() => send({ do: "ok", cell: s.cell }, "칸을 맡았어요")), Promise.resolve())}>
            모두 맡기
          </button>
        </p>
      )}
      <ol className="ui-list role-list">
        {v.slots.map((s) => {
          const fixed = s.state === "had" || s.state === "ok";
          return (
            <li key={s.cell} className="ui-row" data-mine={s.userId === meId || undefined}>
              <span className="ui-row-main">
                <span className="ui-row-title">
                  {s.cell} {s.core && <span className="ui-pill is-hl">핵심</span>}
                </span>
                {(!edit || fixed) && (
                  <span className="ui-row-meta">
                    {s.userId === meId ? "나" : (s.name ?? "아무도 없음")}
                    {STATE[s.state] && `, ${STATE[s.state]}`}
                  </span>
                )}
              </span>
              <span className="ui-row-end">
                {edit && !fixed && (
                  <select aria-label={`${s.cell} 맡을 사람`} value={pick[s.cell] ?? ""} onChange={(e) => setPick({ ...pick, [s.cell]: Number(e.target.value) })}>
                    {v.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id === meId ? `${m.name} (나)` : m.name}
                      </option>
                    ))}
                  </select>
                )}
                {!edit && s.userId === meId && s.state === "wait" && (
                  <>
                    <button type="button" className="btn-sm btn-ghost" disabled={busy} onClick={() => send({ do: "no", cell: s.cell }, "다른 칸을 원한다고 알렸어요")}>
                      다른 칸
                    </button>
                    <button type="button" className="btn-sm btn-primary" disabled={busy} onClick={() => send({ do: "ok", cell: s.cell }, `${s.cell} 칸을 맡았어요`)}>
                      맡기
                    </button>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {edit ? (
        <p className="row role-go">
          <span className="ui-meta">{loadLine(v, pick)}</span>
          {v.offered && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => (setPick(planOf(v)), setEdit(false))}>
              취소
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => send({ do: "propose", plan: Object.entries(pick).map(([cell, userId]) => ({ cell, userId })) }, "모둠원에게 칸을 제안했어요")}
          >
            이대로 제안
          </button>
        </p>
      ) : (
        <p className="row role-go">
          <Link href={`/docs/${docId}`} className="btn btn-sm">
            보고서로
          </Link>
        </p>
      )}
    </section>
  );
}

/** 지금 안에서 아직 안 맡은 칸의 사람 */
function planOf(v: RoleView) {
  const out: Record<string, number> = {};
  for (const s of v.slots) if (s.state !== "had" && s.state !== "ok" && s.userId) out[s.cell] = s.userId;
  return out;
}

/** 사람마다 몇 칸 (핵심 몇) */
function loadLine(v: RoleView, pick: Record<string, number>) {
  return v.members
    .map((m) => {
      const own = v.slots.filter((s) => ((s.state === "had" || s.state === "ok") && s.userId === m.id) || pick[s.cell] === m.id);
      const core = own.filter((s) => s.core).length;
      return `${m.name} ${own.length}칸${core ? `(핵심 ${core})` : ""}`;
    })
    .join(", ");
}
