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
    <main className="narrow">
      <div className="page-head">
        <div>
          <h1>내 AI 연결</h1>
          <p>내가 쓰는 AI를 팀 작업공간에 데려오세요. AI가 한 일은 모두 &quot;{user.name}의 AI&quot;로 따로 표시돼요.</p>
        </div>
      </div>

      <div className="stack">
        <section className="card">
          <span className="badge badge-brand">방법 1 · 가장 쉬움</span>
          <h2 style={{ marginTop: 10 }}>문서 화면의 내장 AI</h2>
          <p className="muted">
            문서를 열면 오른쪽에 &quot;AI에게 부탁하기&quot;가 있어요. 내 Claude API 키를 넣으면 쓸 수 있어요. 키는 이
            브라우저에만 저장되고 서버로 보내지 않아요.
          </p>
        </section>

        <section className="card">
          <span className="badge badge-ai">방법 2 · 고급</span>
          <h2 style={{ marginTop: 10 }}>내가 쓰는 AI를 MCP로 연결</h2>
          <p className="muted">
            Claude Code처럼 MCP를 지원하는 AI에 이 작업공간을 연결하면, 그 AI가 내 팀의 문서·댓글·채팅을 읽고 수정
            제안과 댓글을 남길 수 있어요. AI는 문서를 직접 고칠 수 없고, 사람이 제안을 수락해야 들어가요.
          </p>
          <ActionForm
            action={newToken}
            submit="토큰 만들기"
            fields={[{ name: "name", label: "토큰 이름 (예: 노트북 Claude Code)" }]}
          />
        </section>

        <section className="card">
          <h2>내 토큰</h2>
          {tokens.length === 0 ? (
            <p className="empty">만든 토큰이 없어요.</p>
          ) : (
            <ul className="list">
              {tokens.map((t) => (
                <li key={t.id}>
                  <span className="icon">🔑</span>
                  <div className="grow">
                    <span className="title">{t.name}</span>
                    <small>
                      만든 날 <Time value={t.created_at} /> · 마지막 사용{" "}
                      {t.last_used_at ? <Time value={t.last_used_at} /> : "없음"}
                    </small>
                  </div>
                  <form action={removeToken}>
                    <input type="hidden" name="id" value={t.id} />
                    <button type="submit" className="btn-sm btn-ghost btn-danger">
                      삭제
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
