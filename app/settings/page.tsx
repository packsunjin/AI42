import { requireUser } from "@/lib/auth";
import { listTokens } from "@/lib/tokens";
import ActionForm from "@/components/ActionForm";
import Time from "@/components/Time";
import { changePassword, newToken, removeToken } from "../actions";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const tokens = listTokens(user.id);

  return (
    <main className="narrow">
      <div className="page-head">
        <div>
          <h1>AI 연결</h1>
          <p>내가 쓰는 AI를 글자리에 데려오세요. AI가 한 일은 모두 &quot;{user.name}의 AI&quot;로 따로 표시돼요.</p>
        </div>
      </div>

      <div className="stack">
        <section className="card">
                    <h2>문서 화면에서 바로 쓰기</h2>
          <p className="muted">
            문서를 열면 오른쪽에 &quot;AI에게 부탁하기&quot;가 있어요. 내 Claude API 키를 넣거나, 모둠 패스가 있는 모둠이면 키 없이 바로 쓸 수 있어요.
          </p>
        </section>

        <section className="card">
                    <h2>내가 쓰는 AI 프로그램을 연결하기 (MCP)</h2>
          <p className="muted">
            Claude Code처럼 MCP를 지원하는 AI에 이 작업공간을 연결하면, 그 AI가 내 모둠의 문서와 댓글, 채팅을 읽고 수정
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
                                    <div className="grow">
                    <span className="title">{t.name}</span>
                    <small>
                      만든 날 <Time value={t.created_at} />, 마지막 사용{" "}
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

        <section className="card">
          <h2>비밀번호 바꾸기</h2>
          <ActionForm
            action={changePassword}
            submit="비밀번호 바꾸기"
            fields={[
              { name: "password", label: "지금 비밀번호", type: "password", required: true, auto: "current-password" },
              { name: "next", label: "새 비밀번호 (8자 이상)", type: "password", required: true, auto: "new-password" },
            ]}
          />
        </section>
      </div>
    </main>
  );
}
