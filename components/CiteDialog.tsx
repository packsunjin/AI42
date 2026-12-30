"use client";

import { useMemo, useState } from "react";
import Sheet from "./Sheet";
import { formatRefs, missingOf, refKey, type CiteStyle, type Meta } from "@/lib/cite";

/**
 * 참고문헌 정리 (lib/cite.ts). 주소, DOI, "저자, 제목, 연도" 줄을 붙여 넣으면 한 모양으로 맞춘다.
 * 주소·DOI는 출처 확인처럼 열어서 실제 제목·저자·연도를 가져온다. 참고 칸이 있으면 그 칸을 바꾸고, 없으면 끝에 칸을 만든다.
 */
export default function CiteDialog({ docId, start, onSave, onClose }: {
  docId: number;
  start: string; // 지금 참고 칸에 있는 줄들
  onSave: (lines: string[]) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(start);
  const [style, setStyle] = useState<CiteStyle>(() => {
    try {
      return localStorage.getItem("cite-style") === "apa" ? "apa" : "school";
    } catch {
      return "school";
    }
  });
  const [meta, setMeta] = useState<Record<string, Meta>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const out = useMemo(() => formatRefs(text, style, meta), [text, style, meta]);
  const links = out.refs.filter((r) => (r.url || r.doi) && !r.ai);
  const left = links.filter((r) => !meta[refKey(r)]).length;

  async function look() {
    setBusy(true);
    setMsg("");
    const r = await fetch(`/api/docs/${docId}/cite`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok || !j) return setMsg(j?.error ?? "찾지 못했어요. 인터넷이 되는지 보고 다시 해 주세요.");
    setMeta((m) => ({ ...m, ...j.meta }));
    if (!j.tried) return;
    setMsg(j.found < j.tried ? `${j.tried}개 중 ${j.found}개를 찾았어요. 나머지는 적은 대로 둬요.` : `${j.found}개 모두 찾았어요.`);
  }
  const pick = (s: CiteStyle) => {
    setStyle(s);
    try {
      localStorage.setItem("cite-style", s);
    } catch {}
  };

  return (
    <Sheet title="참고문헌 정리" onClose={onClose} wide>
      <textarea
        className="cite-in"
        aria-label="출처 붙여 넣기"
        rows={6}
        value={text}
        placeholder={"주소, DOI, 또는 저자, 제목, 연도를 한 줄에 하나씩\n김민수, 효모의 발효와 온도, 2023, 과학동아"}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="row cite-opts" role="radiogroup" aria-label="모양">
        <label>
          <input type="radio" name="cite-style" checked={style === "school"} onChange={() => pick("school")} /> 학교
        </label>
        <label>
          <input type="radio" name="cite-style" checked={style === "apa"} onChange={() => pick("apa")} /> APA
        </label>
        {links.length > 0 && (
          <button type="button" className="btn-sm" onClick={look} disabled={busy}>
            {busy ? "주소를 여는 중…" : left ? `주소에서 제목 찾기 ${left}` : "다시 찾기"}
          </button>
        )}
      </div>
      {msg && <small role="status">{msg}</small>}
      {out.refs.length > 0 && (
        <ol className="cite-out" aria-label="정리한 참고문헌">
          {out.refs.map((r) => {
            const miss = missingOf(r);
            return (
              <li key={refKey(r)} data-ai={r.ai || undefined}>
                {r.ai ? <s>{r.raw}</s> : out.lines[out.refs.filter((x) => !x.ai).indexOf(r)]}
                {miss.length > 0 && <small>{r.ai ? miss[0] : `빠진 것: ${miss.join(", ")}`}</small>}
              </li>
            );
          })}
        </ol>
      )}
      <div className="row">
        <button type="button" className="btn-sm btn-primary" disabled={!out.lines.length} onClick={() => onSave(out.lines)}>
          {start ? "참고 칸 바꾸기" : "참고 칸에 넣기"}
        </button>
        <button type="button" className="btn-sm btn-ghost" onClick={onClose}>
          닫기
        </button>
      </div>
    </Sheet>
  );
}
