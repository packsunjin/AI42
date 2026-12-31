import "next/link"; // 속도: 이 화면 묶음에 Link를 넣는다 (없으면 Next.js가 위쪽 화면의 JS를 같이 실어 보낸다)
import { FAQ } from "@/lib/faq";
import { publicMeta } from "@/lib/seo";

export const metadata = publicMeta("/help", "자주 묻는 질문 | 글자리", "글자리 쓰는 법, 모둠 패스, 선생님 초대, 개인정보까지 자주 묻는 질문을 모았어요.");

/** 자주 묻는 질문. 로그인해도 볼 수 있다 */
export default function HelpPage() {
  return (
    <main className="ui-page is-narrow">
      <div className="ui-head">
        <h1>도움말</h1>
      </div>
      <section className="ui-sheet">
        <ul className="ui-list">
          {FAQ.map(([q, a]) => (
            <li key={q}>
              <details className="acc-fold">
                <summary>
                  <span>{q}</span>
                </summary>
                <p className="acc-warn">{a}</p>
              </details>
            </li>
          ))}
        </ul>
      </section>
      <p className="ui-meta">
        <a href="/terms">이용약관</a> <a href="/privacy">개인정보 처리방침</a> <a href="/refund">환불 규정</a>
      </p>
    </main>
  );
}
