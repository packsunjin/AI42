"use client";

import { useEffect, useState } from "react";
import { box } from "@/lib/box";
import { later } from "@/lib/later";
import { KEY_STORAGE } from "@/lib/galaxyClient";
import { standardOf, updatedLabel } from "@/lib/standards";
import { blockLines } from "@/lib/blocks";
import { headingLines } from "@/lib/docView";
import Fold from "./Fold";

/*
 * AI에게 부탁하기. 답은 문서에 바로 넣지 않고 "수정 제안"으로 올려서 모둠원이 고르게 한다.
 * - 기본: 이 기기에서 도는 글자리 AI (돈 안 들고 글이 밖으로 안 나간다). 부탁을 읽고 맞는 도구를 연다
 *   맞춤법·말끝 → 내기 전 점검, 빠진 내용 → 빈 곳 찾기, 메모 → 문장으로 다듬어 제안 (lib/polishClient.ts)
 * - 모둠 패스 + 운영자 키가 있으면: 서버가 대신 부른다 (키 필요 없음)
 * - 내 Claude API 키를 넣었으면: 이 브라우저에서 바로 부른다 (키는 서버로 가지 않음)
 */

type Here = "spell" | "gaps" | "polish" | "one" | "draft";
/** 부탁 → 이 기기 AI가 할 일 */
const hereOf = (r: string): Here | null =>
  /맞춤법|띄어|오타|틀린|문법|말끝|어미|말투|존댓|반말|다로\s?끝/.test(r) ? "spell"
  : /빠진|빈\s?곳|빈\s?칸|부족|뭘\s?더|무엇을\s?더|보충|채워|채울|더\s?쓸|추가할/.test(r) ? "gaps"
  : /질문|물어|인터뷰|같이\s?써/.test(r) ? "one"
  : /다듬|문장으로|매끄|자연스|개조/.test(r) ? "polish"
  : /초안|통째|처음부터|새로\s?써|써\s?줘|써\s?달|써\s?주|작성/.test(r) ? "draft"
  : /정리|고쳐|바꿔|좋게|잘\s?써/.test(r) ? "polish"
  : null;
const QUICK: [string, Here][] = [["초안 쓰기", "draft"], ["맞춤법·말끝 고치기", "spell"], ["빠진 내용 찾기", "gaps"], ["메모를 문장으로", "polish"], ["질문에 답하며 쓰기", "one"]];
/** 문장으로 안 끝난 메모 줄 ("결과 빨간빛 제일 잘 자람") */
// 이미 문장으로 끝난 줄. "~많음", "~됨"처럼 끝난 줄은 메모라서 다듬는다
const SENTENCE = /(다|요|까)[.!?…]*$|[!?)"”」』]$/;

export default function AiPanel({
  docId,
  title,
  kind,
  getText,
  onOther,
  serverAi = false,
  here,
}: {
  docId: number;
  title: string;
  kind: string;
  getText: () => string;
  onOther: () => void; // 쓰던 AI 창 열기 (components/OtherAi.tsx)
  serverAi?: boolean;
  /** 이 기기 AI 도구 열기. spell 은 글이 너무 짧으면 false */
  here: { spell: () => boolean; gaps: () => void; one: () => void };
}) {
  const [key, setKey] = useState("");
  const [request, setRequest] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => setKey(box().getItem(KEY_STORAGE) ?? ""), []);

  function saveKey(form: FormData) {
    const k = String(form.get("key") ?? "").trim();
    box().setItem(KEY_STORAGE, k);
    setKey(k);
  }

  /** 내 키로: 브라우저에서 Claude를 부르고, 제안을 하나씩 서버에 올린다 */
  async function askWithKey(): Promise<string> {
    const { askEdits } = await later(import("@/lib/myClaude"));
    const out = await askEdits(key, kind, title, getText(), request);
    if (out.suggestions.length === 0) return "AI가 고칠 곳을 찾지 못했어요.";
    const failed: string[] = [];
    for (const s of out.suggestions) {
      const r = await fetch(`/api/docs/${docId}/suggestions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...s, request }),
      });
      if (!r.ok) failed.push((await r.json().catch(() => ({}))).error ?? "서버가 받지 않음");
    }
    const ok = out.suggestions.length - failed.length;
    return `제안 ${ok}개를 올렸어요.` + (failed.length ? ` (${failed.length}개는 못 올림: ${failed.join(" / ")})` : "");
  }

  /** 모둠 패스: 서버가 대신 부르고 제안까지 올린다 */
  async function askServer(): Promise<string> {
    const r = await fetch(`/api/docs/${docId}/ai`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request }),
    });
    const d = await r.json().catch(() => ({}));
    return r.ok ? d.message : (d.error ?? "AI를 부르지 못했어요.");
  }

  /** 이 기기 AI: 메모 줄을 문장으로 다듬어 수정 제안으로 올린다 */
  async function polishNotes(): Promise<string> {
    const text = getText();
    const lines = text.split("\n");
    const skip = new Set([...headingLines(text), ...blockLines(text)]);
    const notes = lines.map((l, i) => ({ l: l.trim(), i })).filter(({ l, i }) => !skip.has(i) && l.length >= 4 && /[가-힣]/.test(l) && !SENTENCE.test(l)).slice(0, 12);
    if (!notes.length) return "문장으로 바꿀 메모 줄이 없어요. ‘질문에 답하며 쓰기’로 칸을 채워 보세요.";
    const { polish } = await later(import("@/lib/polishClient"));
    const { parse, toneOf, toSentence } = await later(import("@/lib/tone"));
    const tone = toneOf(text) === "nida" ? "nida" : "da"; // 메모(~함)가 많은 글이어도 문장은 "~다"로
    let ok = 0;
    for (const { l } of notes) {
      // 글자리 AI는 띄어쓰기와 조사만, 말끝은 규칙으로: "실험 전에 가설 세움" → "실험 전에 가설을 세웠다." 이름만 적은 줄("다음 실험 계획")은 그대로
      const base = ((await polish(l)) ?? l).replace(/[ㄱ-ㅎㅏ-ㅣ]+|\p{Extended_Pictographic}/gu, " ").replace(/\s+/g, " ").trim(); // ㅋㅋ, 이모지
      const end = base.replace(/[\s.!?~…]+$/, "");
      const j = (at: number) => (end.charCodeAt(end.length - at) - 0xac00) % 28; // 받침
      const memo = /[가-힣]$/.test(end) && (j(1) === 16 || j(1) === 10 || (/[어음지네]$/.test(end) && (j(2) === 20 || j(2) === 18))); // ~함, ~됨, 만듦, 나눴어, 없어
      const to = memo && parse(base).kind === "clause" ? toSentence(base, tone) : null;
      if (!to || to === l) continue;
      const r = await fetch(`/api/docs/${docId}/suggestions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ find: l, replace: to, reason: "글자리 AI가 메모를 문장으로 다듬었어요", request: "메모를 문장으로" }),
      });
      if (r.ok) ok++;
    }
    return ok ? `제안 ${ok}개를 올렸어요. 아래 수정 제안에서 넣을지 골라 주세요.` : "다듬을 수 있는 메모를 찾지 못했어요. 메모를 짧게(한 줄 70자 안쪽) 써 보세요.";
  }

  async function runHere(what: Here | null) {
    setStatus("");
    if (what === "spell") return setStatus(here.spell() ? "내기 전 점검을 열었어요. 고칠 곳을 하나씩 고치거나 한 번에 고칠 수 있어요." : "글을 조금 더 쓰면(80자쯤) 맞춤법과 말끝을 볼 수 있어요.");
    if (what === "gaps") return here.gaps(), setStatus("빈 곳 찾기를 열었어요. 칸마다 빠진 내용을 질문으로 물어봐요.");
    if (what === "one") return here.one(), setStatus("질문에 답하면 글자리 AI가 문장으로 다듬어 칸에 넣어요.");
    if (what === "draft") return onOther(), setStatus("‘이 기기 AI로 쓰기’를 누르면 적어 둔 재료로 초안을 써요.");
    if (what === null) return setStatus("이 기기 AI는 초안 쓰기, 맞춤법·말끝 고치기, 빠진 내용 찾기, 메모를 문장으로 다듬기를 해요. 위에서 하나를 골라 주세요.");
    setBusy(true);
    setStatus("글자리 AI가 메모를 읽는 중이에요. 처음엔 AI를 받느라 조금 걸려요.");
    try {
      setStatus(await polishNotes());
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "잘 안 됐어요. 잠깐 뒤에 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus("AI가 보고서를 읽는 중이에요. 1분쯤 걸릴 수 있어요.");
    try {
      setStatus(await (serverAi ? askServer() : askWithKey()));
      setRequest("");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "잘 안 됐어요. 잠깐 뒤에 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  }

  const ready = serverAi || key;
  const other = (
    <>
      <button type="button" onClick={onOther}>쓰던 AI로 쓰기</button>
    </>
  );
  return (
    <Fold className="ai-panel" title={<h2>AI에게 부탁하기</h2>}>
      {!ready ? (
        <>
          <form
            className="stack"
            style={{ gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              void runHere(hereOf(request));
            }}
          >
            <textarea aria-label="AI에게 부탁할 내용" value={request} onChange={(e) => setRequest(e.target.value)} placeholder="무엇을 할까요" required />
            <div className="row">
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? "하는 중…" : "부탁하기"}
              </button>
            </div>
            <div className="row ai-quick">
              {QUICK.map(([label, what]) => (
                <button key={what} type="button" className="btn-sm" disabled={busy} onClick={() => void runHere(what)}>
                  {label}
                </button>
              ))}
            </div>
            {status && (
              <p className="banner" style={{ margin: 0 }}>
                {status}
              </p>
            )}
          </form>
          {other}
          <details>
            <summary>API 키</summary>
            <form action={saveKey}>
              <p className="ui-meta">이 브라우저에만 저장돼요. 공용 컴퓨터에서는 넣지 마세요.</p>
              <div className="row" style={{ flexWrap: "nowrap" }}>
                <input name="key" type="password" aria-label="Claude API 키" placeholder="sk-ant-..." required />
                <button type="submit">키 저장</button>
              </div>
            </form>
          </details>
        </>
      ) : (
        <form onSubmit={ask} className="stack" style={{ gap: 10 }}>
          <textarea
            aria-label="AI에게 부탁할 내용"
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            placeholder="무엇을 할까요"
            required
          />
          <div className="row">
            <button type="submit" disabled={busy}>
              {busy ? "읽는 중…" : "부탁하기"}
            </button>
            <span className="spacer" />
            {serverAi ? (
              <span className="ui-pill">모둠 패스</span>
            ) : (
              <button
                type="button"
                className="btn-sm btn-ghost"
                onClick={() => {
                  box().removeItem(KEY_STORAGE);
                  setKey("");
                }}
              >
                키 지우기
              </button>
            )}
          </div>
          <small className="ui-meta">{standardOf(kind).label} 기준, {updatedLabel()}. 답은 수정 제안으로</small>
          {status && (
            <p className="banner" style={{ margin: 0 }}>
              {status}
            </p>
          )}
        </form>
      )}
      {ready && other}
    </Fold>
  );
}
