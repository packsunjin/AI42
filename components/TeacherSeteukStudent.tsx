"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { checkRecord, countText } from "@/lib/neis";
import { fitRecord } from "@/lib/recordFit";
import { SETEUK_NAME, type SeteukPiece, type SeteukStudent } from "@/lib/teacherSeteukTypes";
import { toast } from "./Toast";

export const LIMIT = 1500; // 나이스 세특 한도 (바이트)
export type Saved = { order: string[]; on: string[]; text: string | null };

export const startOf = (s: SeteukStudent): Saved => ({ order: s.pieces.map((p) => p.id), on: s.pieces.filter((p) => p.on).map((p) => p.id), text: null });

/** 저장된 차례·고름을 지금 조각에 맞춘다 (새 조각은 뒤에, 없어진 조각은 뺀다) */
export function mergeSaved(s: SeteukStudent, saved: Saved | null): Saved {
  const st = startOf(s);
  if (!saved?.order) return st;
  const ids = new Set(st.order);
  return {
    order: [...saved.order.filter((id) => ids.has(id)), ...st.order.filter((id) => !saved.order.includes(id))],
    on: [...saved.on.filter((id) => ids.has(id)), ...st.on.filter((id) => !saved.order.includes(id))],
    text: typeof saved.text === "string" ? saved.text : null,
  };
}

export function picked(s: SeteukStudent, st: Saved): SeteukPiece[] {
  const byId = new Map(s.pieces.map((p) => [p.id, p]));
  return st.order.filter((id) => st.on.includes(id)).map((id) => byId.get(id)!).filter(Boolean);
}

/** 고른 조각을 한도에 맞춘 초안, 고친 글이 있으면 그 글 */
export function finalOf(s: SeteukStudent, st: Saved) {
  const draft = fitRecord(picked(s, st).map((p) => ({ kind: p.fit, text: p.text })), LIMIT, { career: s.career });
  return { draft, text: st.text ?? draft.text };
}

const FILLER = /매우|정말|아주|굉장히|너무|무척|상당히|그리고|그래서|또한|특히/g;
const norm = (t: string) => t.replace(FILLER, "").replace(/[\s.,!?。‘’'"“”·]/g, "");
const split = (t: string) =>
  t
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((x) => x.trim())
    .filter(Boolean);

/** 문장마다 어느 조각(기록)에서 왔는지. 못 찾으면 근거 없음 */
function proofOf(text: string, pieces: SeteukPiece[]) {
  const ps = pieces.map((p) => ({ p, n: norm(p.text) }));
  return split(text).map((s) => {
    const n = norm(s);
    const hit = n.length >= 4 ? ps.find((x) => x.n.includes(n) || split(x.p.text).some((y) => norm(y).length >= 8 && n.includes(norm(y)))) : undefined;
    return { s, p: hit?.p };
  });
}

const ENDS = /(함|음|임|됨|짐|봄|옴|줌|씀|김|냄|남|짐|힘|림|침|팀|움)\.?$/;

export default function TeacherSeteukStudent({ s, st, put }: { s: SeteukStudent; st: Saved; put: (next: Saved) => void }) {
  const byId = new Map(s.pieces.map((p) => [p.id, p]));
  const list = st.order.map((id) => byId.get(id)).filter((p): p is SeteukPiece => !!p);
  const { draft, text } = finalOf(s, st);
  const n = countText(text);
  const proofs = proofOf(text, s.pieces);
  const backed = proofs.filter((x) => x.p).length;
  const flags = checkRecord(text).map((f) => `${f.text}: ${f.why}`);
  if (s.name && text.includes(s.name)) flags.unshift(`${s.name}: 학생 이름은 적지 않아요.`);
  const loose = proofs.filter((x) => !ENDS.test(x.s)).length;
  if (loose) flags.push(`말끝이 '~함', '~임'이 아닌 문장 ${loose}개`);

  const move = (id: string, d: -1 | 1) => {
    const o = [...st.order];
    const a = o.indexOf(id);
    const b = a + d;
    if (b < 0 || b >= o.length) return;
    [o[a], o[b]] = [o[b], o[a]];
    put({ ...st, order: o });
  };
  const toggle = (id: string) => put({ ...st, on: st.on.includes(id) ? st.on.filter((x) => x !== id) : [...st.on, id] });

  return (
    <section className="ui-sheet stk-student fit" data-student={s.name} aria-label={`${s.name} 세특`}>
      <div className="ui-sheet-head">
        <h2>
          {s.name} <span className="ui-meta">{s.team}</span>
        </h2>
        {st.text !== null && <span className="ui-pill">고친 글</span>}
      </div>
      {list.length === 0 ? (
        <p className="ui-empty cls-empty">남긴 기록이 없어요</p>
      ) : (
        <div className="stk-cols">
          <div>
            <h3 className="fit-h">
              조각 {st.on.filter((id) => byId.has(id)).length}/{list.length}
            </h3>
            <ol className="fit-list">
              {list.map((p, i) => {
                const on = st.on.includes(p.id);
                return (
                  <li key={p.id} className="fit-piece" data-on={on || undefined} data-id={p.id}>
                    <label className="fit-pick">
                      <span className="tap-box"><input type="checkbox" checked={on} onChange={() => toggle(p.id)} aria-label={`${SETEUK_NAME[p.kind]} ${p.source}`} /></span>
                      <span>
                        <span className="who-chip">{SETEUK_NAME[p.kind]}</span> <span className="ui-meta">{p.source}</span>
                        <span className={p.own ? "ui-pill is-ok" : "ui-pill"} data-tip={p.proof}>
                          {p.own ? "쓴 글" : "기록"}
                        </span>
                        <span className="fit-text">{p.text}</span>
                      </span>
                    </label>
                    <span className="fit-move">
                      <button type="button" className="btn-sm" aria-label="위로" disabled={i === 0} onClick={() => move(p.id, -1)}>
                        <ArrowUp size={16} aria-hidden />
                      </button>
                      <button type="button" className="btn-sm" aria-label="아래로" disabled={i === list.length - 1} onClick={() => move(p.id, 1)}>
                        <ArrowDown size={16} aria-hidden />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="fit-out">
            <h3 className="fit-h">
              초안{" "}
              <output className="fit-count" data-over={n.bytes > LIMIT || undefined} aria-label="바이트">
                {n.bytes.toLocaleString()}/{LIMIT.toLocaleString()}바이트
              </output>
            </h3>
            <textarea aria-label={`${s.name} 세특 초안`} value={text} placeholder="조각을 골라요" onChange={(e) => put({ ...st, text: e.target.value })} />
            <p className="ui-meta">
              {n.chars}자, 근거 있는 문장 {backed}/{proofs.length}
              {st.text === null && draft.raw > LIMIT ? `, 원래 ${draft.raw.toLocaleString()}바이트` : ""}
            </p>
            {flags.length > 0 && (
              <ul className="fit-flags">
                {flags.map((f, k) => (
                  <li key={k}>{f}</li>
                ))}
              </ul>
            )}
            <ol className="stk-proof" aria-label="문장마다 근거">
              {proofs.map((x, k) => (
                <li key={k} data-none={x.p ? undefined : ""}>
                  {x.p ? (
                    <span className="ui-pill is-ok" data-tip={`${x.p.source}: ${x.p.proof}`}>
                      근거
                    </span>
                  ) : (
                    <span className="ui-pill is-hl">근거 없음</span>
                  )}
                  <span>{x.s}</span>
                </li>
              ))}
            </ol>
            <p>
              <button
                type="button"
                className="btn"
                disabled={!text}
                onClick={() => navigator.clipboard.writeText(text).then(() => toast("복사했어요"), () => toast("복사하지 못했어요", "error"))}
              >
                복사
              </button>{" "}
              {st.text !== null && (
                <button type="button" className="btn-sm" onClick={() => put({ ...st, text: null })}>
                  고른 조각으로 되돌리기
                </button>
              )}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
