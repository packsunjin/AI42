import { FAQ } from "@/lib/faq";

export const metadata = { title: "도움말 | 글자리" };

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
