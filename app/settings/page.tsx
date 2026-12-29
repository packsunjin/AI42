import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listTokens } from "@/lib/tokens";
import ActionForm from "@/components/ActionForm";
import Time from "@/components/Time";
import { newToken, removeToken } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI 연결 — 글자리" };

export default async function SettingsPage() {
  const user = await requireUser();
  const tokens = listTokens(user.id);

  return (
    <main className="ui-page is-narrow">
      <div className="ui-head">
        {/* 폰에서는 내 계정에서 들어온다. 컴퓨터는 옆 메뉴에 있어서 뒤로 단추가 없다 */}
        <Link href="/me" className="ui-back acc-back" aria-label="내 계정">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>AI 연결</h1>
      </div>

      <section className="ui-sheet">
        <div className="ui-row">
          <span className="ui-row-main">
            <span className="ui-row-title">글자리 AI</span>
            <span className="ui-row-meta">문서 화면에서 바로, 연결 없이</span>
          </span>
          <span className="ui-pill is-ok">켜짐</span>
        </div>
      </section>

      <section className="ui-sheet">
        <div className="ui-sheet-head">
          <h2>MCP 토큰</h2>
        </div>
        <p className="ui-meta">Claude Code 같은 AI 프로그램이 내 모둠의 문서, 댓글, 채팅을 읽고 수정 제안을 남겨요. 고치는 건 사람이 수락해야 들어가요.</p>
        {tokens.length > 0 && (
          <ul className="ui-list">
            {tokens.map((t) => (
              <li key={t.id} className="ui-row">
                <span className="ui-row-main">
                  <span className="ui-row-title">{t.name}</span>
                  <span className="ui-row-meta">
                    만든 날 <Time value={t.created_at} />, 마지막 사용 {t.last_used_at ? <Time value={t.last_used_at} /> : "없음"}
                  </span>
                </span>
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
        <div className="acc-token-new">
          <ActionForm action={newToken} submit="토큰 만들기" inline fields={[{ name: "name", label: "토큰 이름", placeholder: "노트북 Claude Code" }]} />
        </div>
      </section>
    </main>
  );
}
