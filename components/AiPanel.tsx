"use client";

import { useEffect, useState } from "react";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

/*
 * 내장 AI: 내 Claude API 키로, 이 브라우저에서 바로 Claude를 부른다 (키는 우리 서버로 가지 않음).
 * Claude의 답은 문서에 바로 넣지 않고 "수정 제안"으로 올려서 팀원이 수락하게 한다.
 */

const KEY_STORAGE = "ai42-anthropic-key";

const Output = z.object({
  suggestions: z.array(
    z.object({
      find: z.string(), // 바꿀 원래 글 (문서에 정확히 한 번)
      replace: z.string(), // 새 글
      reason: z.string(), // 이유
    }),
  ),
});

const SYSTEM = `당신은 고등학생 팀이 함께 쓰는 생기부(학교생활기록부) 프로젝트 문서를 돕는 AI입니다.
학생의 요청을 읽고, 문서를 고칠 수정 제안을 만드세요. 제안은 팀원이 읽고 수락해야 문서에 들어갑니다.

규칙:
- find 는 문서에 있는 글을 한 글자도 바꾸지 않고 그대로 옮긴 것이어야 하고, 문서에 딱 한 번만 나오는 부분이어야 합니다.
  짧은 단어가 여러 번 나오면 앞뒤를 더 붙여 길게 잡으세요.
- 문서 끝에 새 내용을 덧붙이려면 find 를 빈 문자열로 두세요.
- 학생이 쓴 글의 말투와 생각은 살리고, 필요한 부분만 작게 고치세요. 글 전체를 새로 쓰지 마세요.
- reason 에는 왜 고치면 좋은지 한두 문장으로 쓰세요.
- 제안은 많아야 5개. 고칠 것이 없으면 빈 목록을 돌려주세요.`;

export default function AiPanel({ docId, title, getText }: { docId: number; title: string; getText: () => string }) {
  const [key, setKey] = useState("");
  const [request, setRequest] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => setKey(localStorage.getItem(KEY_STORAGE) ?? ""), []);

  function saveKey(form: FormData) {
    const k = String(form.get("key") ?? "").trim();
    localStorage.setItem(KEY_STORAGE, k);
    setKey(k);
  }

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus("AI가 생각하는 중… (1분쯤 걸릴 수 있어요)");
    try {
      const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
      const res = await client.beta.messages.parse({
        model: "claude-opus-5-5",
        max_tokens: 16000,
        // 안전 문제로 거절되면 서버가 다른 모델로 다시 시도한다
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: betaZodOutputFormat(Output) },
        system: SYSTEM,
        messages: [
          {
            role: "user",
            content: `<document title="${title}">\n${getText()}\n</document>\n\n요청: ${request}`,
          },
        ],
      });
      if (res.stop_reason === "refusal") return setStatus("⚠ AI가 이 요청을 거절했어요.");
      if (res.stop_reason === "max_tokens") return setStatus("⚠ 답이 너무 길어서 잘렸어요. 요청을 더 작게 나눠 주세요.");
      const out = res.parsed_output;
      if (!out) return setStatus("⚠ AI 답을 읽지 못했어요. 다시 시도해 주세요.");
      if (out.suggestions.length === 0) return setStatus("AI가 고칠 곳을 찾지 못했어요.");

      // 제안을 하나씩 올린다. 문서와 안 맞는 제안은 서버가 거절한다.
      const failed: string[] = [];
      for (const s of out.suggestions) {
        const r = await fetch(`/api/docs/${docId}/suggestions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(s),
        });
        if (!r.ok) failed.push((await r.json().catch(() => ({}))).error ?? "실패");
      }
      const ok = out.suggestions.length - failed.length;
      setStatus(`제안 ${ok}개를 올렸어요.` + (failed.length ? ` (${failed.length}개는 못 올림: ${failed.join(" / ")})` : ""));
      setRequest("");
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) setStatus("⚠ API 키가 틀렸어요.");
      else if (err instanceof Anthropic.RateLimitError) setStatus("⚠ 요청이 너무 많아요. 잠시 뒤에 다시 해 주세요.");
      else if (err instanceof Anthropic.APIConnectionError) setStatus("⚠ Claude에 연결하지 못했어요. 인터넷을 확인해 주세요.");
      else if (err instanceof Anthropic.APIError) setStatus(`⚠ Claude 오류 (${err.status}): ${err.message}`);
      else setStatus("⚠ " + (err instanceof Error ? err.message : "알 수 없는 오류"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card ai-panel">
      <h2>🤖 AI에게 부탁하기</h2>
      {!key ? (
        <form action={saveKey}>
          <p className="muted">
            내 Claude API 키를 넣으세요. 이 브라우저에만 저장되고 서버로 보내지 않아요. (공용 컴퓨터에서는 쓰지 마세요)
          </p>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input name="key" type="password" aria-label="Claude API 키" placeholder="sk-ant-..." required />
            <button type="submit">저장</button>
          </div>
        </form>
      ) : (
        <form onSubmit={ask} className="stack" style={{ gap: 10 }}>
          <textarea
            aria-label="AI에게 부탁할 내용"
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            placeholder="예: 연구 동기 부분을 더 구체적으로 다듬어 줘"
            required
          />
          <div className="row">
            <button type="submit" disabled={busy}>
              {busy ? "생각하는 중…" : "✨ 부탁하기"}
            </button>
            <span className="spacer" />
            <button
              type="button"
              className="btn-sm btn-ghost"
            onClick={() => {
              localStorage.removeItem(KEY_STORAGE);
              setKey("");
            }}
          >
              키 지우기
            </button>
          </div>
          <small>AI의 답은 바로 문서에 들어가지 않고 아래 &quot;AI 수정 제안&quot;에 올라가요.</small>
          {status && <p className="banner" style={{ margin: 0 }}>{status}</p>}
        </form>
      )}
    </section>
  );
}
