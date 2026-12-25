"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SpellCheck } from "lucide-react";
import HeadIcon from "./HeadIcon";
import { sentencesOf, skipKey, skippedOn, spellFixes, type Fix } from "@/lib/spell";

const KINDS = ["맞춤법", "띄어쓰기", "말끝", "말투"] as const;

/*
 * 내기 전 점검 (lib/spell.ts). 규칙으로 찾은 것은 바로 보이고, 띄어쓰기는 누르면 글자리 AI도 본다 (이 기기에서, 문장마다 한 번).
 * "그대로 두기"는 이 기기에만 남는다.
 */
export default function Spell({ docId, text, getText, fix, onCount }: {
  docId: number;
  text: string; // 적다가 멈췄을 때의 글
  getText: () => string; // 지금 글
  fix: (fixes: Fix[]) => (() => boolean) | null; // 고치고, 되돌리는 함수를 돌려준다
  onCount: (n: number) => void; // 남은 곳 수 (채점 기준에 알려 준다)
}) {
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const seen = useRef(new Map<string, string | null>()); // 글자리 AI가 본 조각 → 고친 것
  const [ver, setVer] = useState(0);
  const [aiOn, setAiOn] = useState(false);
  const [busy, setBusy] = useState<[number, number] | null>(null); // 본 문장, 모두
  const [list, setList] = useState(false);
  const [msg, setMsg] = useState("");
  const [undo, setUndo] = useState<(() => boolean) | null>(null);
  useEffect(() => {
    setSkip(skippedOn(docId));
    if (location.hash === "#spell") {
      setList(true);
      setTimeout(() => document.getElementById("spell")?.scrollIntoView({ block: "center" }));
    }
  }, [docId]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => spellFixes(text, undefined, seen.current), [text, ver]);
  const fixes = useMemo(() => all.filter((f) => !skip.has(f.id)), [all, skip]);
  useEffect(() => onCount(fixes.length), [fixes.length, onCount]);
  useEffect(() => () => onCount(-1), [onCount]);

  // 글자리 AI: 켜 두면 새로 쓴 문장만 더 본다
  useEffect(() => {
    if (!aiOn) return;
    let stop = false;
    (async () => {
      const { spacing } = await import("@/lib/polishClient");
      const each = [...new Set(sentencesOf(text).map((x) => x.s))];
      const todo = each.filter((s) => !seen.current.has(s));
      let n = each.length - todo.length;
      for (const s of todo) {
        if (stop) return;
        setBusy([n, each.length]);
        const out = await spacing(s);
        if (stop) return;
        if (out === undefined) {
          setAiOn(false);
          setBusy(null);
          return setMsg("글자리 AI를 받지 못했어요. 인터넷이 되면 다시 눌러 주세요.");
        }
        seen.current.set(s, out);
        n++;
        if (out) setVer((v) => v + 1);
      }
      setBusy(null);
    })();
    return () => {
      stop = true;
    };
  }, [aiOn, text]);

  function apply(ids: string[]) {
    const now = spellFixes(getText(), skip, seen.current).filter((f) => ids.includes(f.id));
    if (!now.length) return setMsg("그새 글이 바뀌었어요. 다시 봐 주세요.");
    const back = fix(now);
    if (!back) return setMsg("고치지 못했어요. 다시 해 주세요.");
    setUndo(() => back);
    setMsg(`${now.length}곳을 고쳤어요.`);
  }
  function keep(ids: string[]) {
    const next = new Set([...skip, ...ids]);
    setSkip(next);
    localStorage.setItem(skipKey(docId), JSON.stringify([...next].slice(-300)));
  }
  const by = KINDS.map((k) => [k, fixes.filter((f) => f.kind === k).length] as const).filter(([, n]) => n);
  const hidden = all.length - fixes.length;

  return (
    <section className="card spell" id="spell">
      <h2><HeadIcon icon={SpellCheck} color="#9db4ff" />내기 전 점검{fixes.length ? ` ${fixes.length}곳` : ""}</h2>
      <small>
        {fixes.length ? by.map(([k, n]) => `${k} ${n}곳`).join(", ") : "고칠 곳을 못 찾았어요."}
        {aiOn && !busy ? " 띄어쓰기는 글자리 AI도 봤어요." : ""}
      </small>
      {busy && <small role="status">글자리 AI가 띄어쓰기를 보는 중… {busy[0]}/{busy[1]}문장</small>}
      {list && fixes.length > 0 && (
        <div className="gap-list">
          {fixes.map((f) => (
            <div key={f.id} className="gap">
              <b>{f.from.trim() ? `${f.show[0]} → ${f.show[1] || "빼기"}` : f.why}</b>
              {f.from.trim() && <small>{f.why}</small>}
              <small className="gap-quote">{f.quote}</small>
              <div className="row">
                <button type="button" className="btn-sm" onClick={() => apply([f.id])}>고치기</button>
                <button type="button" className="btn-sm btn-ghost" onClick={() => keep([f.id])}>그대로 두기</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="row gap-foot">
        {fixes.length > 0 && <button type="button" className="btn-sm btn-primary" onClick={() => apply(fixes.map((f) => f.id))}>{fixes.length}곳 다 고치기</button>}
        {fixes.length > 0 && <button type="button" className="btn-sm" onClick={() => setList(!list)}>{list ? "접기" : "하나씩 보기"}</button>}
        {!aiOn && <button type="button" className="btn-sm btn-ghost" onClick={() => (setMsg(""), setAiOn(true))}>띄어쓰기 AI로도 보기</button>}
        {undo && (
          <button type="button" className="btn-sm btn-ghost" onClick={() => (setMsg(undo() ? "되돌렸어요." : "되돌리지 못했어요."), setUndo(null))}>
            되돌리기
          </button>
        )}
        {hidden > 0 && (
          <button type="button" className="btn-sm btn-ghost" onClick={() => (setSkip(new Set()), localStorage.removeItem(skipKey(docId)))}>
            그대로 둔 {hidden}곳 다시 보기
          </button>
        )}
      </div>
      {msg && <small role="status">{msg}</small>}
    </section>
  );
}
