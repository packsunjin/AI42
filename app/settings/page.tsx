import { requireUser } from "@/lib/auth";
import { listTokens } from "@/lib/tokens";
import ActionForm from "@/components/ActionForm";
import Time from "@/components/Time";
import { newToken, removeToken } from "../actions";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const tokens = listTokens(user.id);

  return (
    <main>
      <h1>내 AI 연결</h1>

      <h2>방법 1: 문서 화면의 내장 AI</h2>
      <p>
        문서를 열면 아래쪽에 "AI에게 부탁하기"가 있어요. 내 Claude API 키를 넣으면 쓸 수 있어요.
        키는 이 브라우저에만 저장되고 서버로 보내지 않아요.
      </p>

      <h2>방법 2: 내가 쓰는 AI를 MCP로 연결</h2>
      <p>
        Claude Code처럼 MCP를 지원하는 AI에 이 작업공간을 연결하면, 그 AI가 내 팀의 문서·댓글·채팅을 읽고
        수정 제안과 댓글을 남길 수 있어요. AI는 문서를 직접 고칠 수 없고, 사람이 제안을 수락해야 들어가요.
        AI가 한 일은 모두 &quot;{user.name}의 AI&quot;로 표시돼요.
      </p>
      <ActionForm
        action={newToken}
        submit="토큰 만들기"
        fields={[{ name: "name", label: "토큰 이름 (예: 노트북 Claude Code)" }]}
      />

      <h3>내 토큰</h3>
      {tokens.length === 0 ? (
        <p>만든 토큰이 없어요.</p>
      ) : (
        <ul>
          {tokens.map((t) => (
            <li key={t.id}>
              {t.name} — 만든 날 <Time value={t.created_at} />, 마지막 사용{" "}
              {t.last_used_at ? <Time value={t.last_used_at} /> : "없음"}{" "}
              <form action={removeToken} style={{ display: "inline" }}>
                <input type="hidden" name="id" value={t.id} />
                <button type="submit">삭제</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
