"use client";

import { useMemo, useState } from "react";
import { Link2 } from "lucide-react";
import HeadIcon from "./HeadIcon";
import { SAY, sourcesOf, type Checked, type Source } from "@/lib/sources";

/*
 * 출처 확인 (lib/sources.ts, 서버는 lib/sourceCheck.ts). 적은 주소가 정말 열리는지, 제목이 맞는지, DOI가 진짜인지 본다.
 * AI가 지어낸 출처를 잡으려는 것. 주소 없는 줄과 AI를 출처로 적은 줄은 열어 보지 않고 바로 알려 준다.
 */
export default function SourceCheck({ docId, text, onLine }: { docId: number; text: string; onLine: (line: number) => void }) {
  const list = useMemo(() => sourcesOf(text), [text]);
  const [got, setGot] = useState<Record<string, Checked>>({});
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  if (!list.length) return null;

  const stat = (s: Source) => s.status ?? got[s.key]?.status;
  const level = (n: number) => list.filter((s) => stat(s) && SAY[stat(s)!][2] === n).length;
  const left = list.filter((s) => !stat(s)).length;
  // 고칠 것, 직접 볼 것, 아직 안 연 것, 괜찮은 것 순서로 (같은 것끼리는 글 순서대로)
  const rank = (s: Source) => { const st = stat(s); return st ? [0, 1, 3][2 - SAY[st][2]] : 2; };
  const shown = [...list].sort((x, y) => rank(x) - rank(y));
  const sum = [["고칠 것", level(2)], ["직접 볼 것", level(1)], ["괜찮은 것", level(0)], ["아직 안 열어 본 주소", left]].filter(([, n]) => n);

  async function check() {
    setBusy(true);
    setMsg("");
    const r = await fetch(`/api/docs/${docId}/sources`, { method: "POST" }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok || !j) return setMsg(j?.error ?? "확인하지 못했어요. 인터넷이 되는지 보고 다시 해 주세요.");
    setGot((g) => ({ ...g, ...Object.fromEntries((j.results as Checked[]).map((x) => [x.key, x])) }));
    setOpen(true);
    if (j.more) setMsg(`앞의 20개만 열어 봤어요. 나머지 ${j.more}개는 직접 열어 보세요.`);
  }

  return (
    <section className="card sources" id="sources">
      <h2><HeadIcon icon={Link2} color="#9db4ff" />출처 확인 {list.length}개</h2>
      <small>{sum.map(([k, n]) => `${k} ${n}`).join(", ")}</small>
      {left > 0 && <small>누르면 적은 주소를 열어 정말 있는지, 제목이 맞는지, DOI가 진짜인지 봐요. AI가 지어낸 출처를 잡을 수 있어요.</small>}
      {open && (
        <div className="gap-list">
          {shown.map((s) => {
            const c = s.status ? undefined : got[s.key];
            const st = stat(s);
            const [name, todo] = st ? SAY[st] : ["아직 안 열어 봤어요", ""];
            const href = s.doi ? `https://doi.org/${s.doi}` : s.url;
            return (
              <div key={s.key} className="gap" data-status={st ?? "left"}>
                <b>{name}</b>
                {c?.title && <small>실제 제목: {c.title}</small>}
                {(c?.why || todo) && <small>{[c?.why, todo].filter(Boolean).join(" ")}</small>}
                <small className="gap-quote">{s.text}</small>
                <div className="row">
                  {href && <a className="btn btn-sm btn-ghost" href={href} target="_blank" rel="noopener noreferrer">열어 보기</a>}
                  <button type="button" className="btn-sm btn-ghost" onClick={() => onLine(s.line)}>이 줄로 가기</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="row gap-foot">
        {list.some((s) => !s.status) && (
          <button type="button" className="btn-sm btn-primary" onClick={check} disabled={busy}>
            {busy ? "주소를 여는 중…" : left ? "주소 열어 보기" : "다시 열어 보기"}
          </button>
        )}
        <button type="button" className="btn-sm" onClick={() => setOpen(!open)}>{open ? "접기" : "하나씩 보기"}</button>
      </div>
      {msg && <small role="status">{msg}</small>}
    </section>
  );
}
