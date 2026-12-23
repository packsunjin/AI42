"use client";

import { useEffect, useState } from "react";
import { box } from "@/lib/box";
import HeadIcon from "./HeadIcon";
import { Bot } from "lucide-react";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { MODEL, Output, systemFor, userMessage } from "@/lib/aiPrompt";
import { standardOf, updatedLabel } from "@/lib/standards";

/*
 * AI에게 부탁하기. 답은 문서에 바로 넣지 않고 "수정 제안"으로 올려서 모둠원이 고르게 한다.
 * - 모둠 패스 + 운영자 키가 있으면: 서버가 대신 부른다 (키 필요 없음)
 * - 아니면: 내 Claude API 키로 이 브라우저에서 바로 부른다 (키는 서버로 가지 않음)
 */
const KEY_STORAGE = "ai42-anthropic-key";

export default function AiPanel({
  docId,
  title,
  kind,
  getText,
  onOther,
  serverAi = false,
}: {
  docId: number;
  title: string;
  kind: string;
  getText: () => string;
  onOther: () => void; // 쓰던 AI 창 열기 (components/OtherAi.tsx)
  serverAi?: boolean;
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
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    const res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      // 안전 문제로 거절되면 다른 모델로 다시 시도한다
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(Output) },
      system: systemFor(kind),
      messages: [{ role: "user", content: userMessage(title, getText(), request) }],
    });
    if (res.stop_reason === "refusal") return "AI가 이 요청을 거절했어요.";
    if (res.stop_reason === "max_tokens") return "답이 너무 길어서 잘렸어요. 요청을 더 작게 나눠 주세요.";
    const out = res.parsed_output;
    if (!out) return "AI 답을 읽지 못했어요. 다시 시도해 주세요.";
    if (out.suggestions.length === 0) return "AI가 고칠 곳을 찾지 못했어요.";
    const failed: string[] = [];
    for (const s of out.suggestions) {
      const r = await fetch(`/api/docs/${docId}/suggestions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...s, request }),
      });
      if (!r.ok) failed.push((await r.json().catch(() => ({}))).error ?? "실패");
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

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus("AI가 문서를 읽는 중이에요. 1분쯤 걸릴 수 있어요.");
    try {
      setStatus(await (serverAi ? askServer() : askWithKey()));
      setRequest("");
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) setStatus("API 키가 틀렸어요. 키를 지우고 다시 넣어 주세요.");
      else if (err instanceof Anthropic.RateLimitError) setStatus("요청이 너무 많아요. 잠시 뒤에 다시 해 주세요.");
      else if (err instanceof Anthropic.APIConnectionError) setStatus("Claude에 연결하지 못했어요. 인터넷을 확인해 주세요.");
      else if (err instanceof Anthropic.APIError) setStatus(`Claude 오류 (${err.status}): ${err.message}`);
      else setStatus(err instanceof Error ? err.message : "알 수 없는 오류가 났어요.");
    } finally {
      setBusy(false);
    }
  }

  const ready = serverAi || key;
  return (
    <section className="card ai-panel">
      <h2><HeadIcon icon={Bot} color="#3d7bff" />AI에게 부탁하기</h2>
      <p className="muted">쓰던 챗GPT나 제미나이에 붙여 넣을 부탁글을 만들어 줘요. 받은 글은 칸마다 나눠 넣고, AI가 보탠 것은 진짜인지 물어봐요.</p>
      <button type="button" className={ready ? "" : "btn-primary"} onClick={onOther}>쓰던 AI로 쓰기</button>
      {!ready ? (
        <details>
          <summary>내 Claude API 키로 여기서 바로 부탁하기</summary>
          <form action={saveKey}>
            <p className="muted">키는 이 브라우저에만 저장돼요. 공용 컴퓨터에서는 넣지 마세요.</p>
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <input name="key" type="password" aria-label="Claude API 키" placeholder="sk-ant-..." required />
              <button type="submit">저장</button>
            </div>
          </form>
        </details>
      ) : (
        <form onSubmit={ask} className="stack" style={{ gap: 10 }}>
          <textarea
            aria-label="AI에게 부탁할 내용"
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            placeholder="예: 탐구 동기를 수업 내용과 이어지게 다듬어 줘"
            required
          />
          <div className="row">
            <button type="submit" disabled={busy}>
              {busy ? "읽는 중…" : "부탁하기"}
            </button>
            <span className="spacer" />
            {serverAi ? (
              <small>모둠 패스로 키 없이 쓰는 중</small>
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
          <small>
            {standardOf(kind).label} 기준({updatedLabel()})으로 봐요. AI 답은 문서에 바로 들어가지 않고 아래 수정 제안에 올라가요. 넣을지는 모둠원이 정해요.
          </small>
          {status && (
            <p className="banner" style={{ margin: 0 }}>
              {status}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
