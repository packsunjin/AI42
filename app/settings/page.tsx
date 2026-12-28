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
          <h1>AI 연결</h1>
          <p>내가 쓰는 AI를 글자리에 데려오세요. AI가 한 일은 모두 &quot;{user.name}의 AI&quot;로 따로 표시돼요.</p>
        </div>
      </div>

      <div className="stack">
        <section className="card">
          <h2>챗GPT, 제미나이처럼 쓰던 AI로 쓰기</h2>
          <p className="muted">
            연결할 것 없이 바로 돼요. 문서 위의 &quot;AI&quot;를 누르면 우리 재료를 넣은 부탁글이 나와요. 쓰던 AI에 붙여 넣고, 받은 글을 다시
            가져오면 칸마다 나눠 넣고 AI가 보탠 것을 물어봐요.
          </p>
        </section>

        <section className="card">
          <h2>문서 화면에서 바로 쓰기</h2>
          <p className="muted">
            문서를 열면 오른쪽에 &quot;AI에게 부탁하기&quot;가 있어요. 맞춤법·말끝 고치기, 빠진 내용 찾기, 메모를 문장으로 다듬기는 이 기기에서 도는 글자리 AI가 따로 살 것 없이 해요. 글을 새로 쓰는 부탁은 내 Claude API 키를 넣으면 여기서 바로 할 수 있어요.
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
                    <button type="submit" className="btn-sm btn-quiet">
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
