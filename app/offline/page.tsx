import "next/link"; // 속도: 이 화면 묶음에 Link를 넣는다 (없으면 Next.js가 위쪽 화면의 JS를 같이 실어 보낸다)
export const metadata = { title: "인터넷이 끊겼어요 | 글자리" };

/**
 * 인터넷이 끊겼는데 이 기기에 없는 페이지를 열 때 (public/sw.js). 남은 문서 목록은 public/offline.js 가 채운다.
 * 목록 칸은 React 가 다시 그리지 않게 dangerouslySetInnerHTML 로 둔다.
 */
export default function OfflinePage() {
  return (
    <main className="ui-page is-narrow acc-state">
      <h1>인터넷이 끊겼어요</h1>
      <button type="button" id="offline-retry" className="btn btn-primary">
        다시 시도
      </button>
      <section className="ui-sheet">
        <div className="ui-sheet-head">
          <h2>이 기기에 있는 보고서</h2>
        </div>
        <div id="offline-docs" dangerouslySetInnerHTML={{ __html: "<p>찾는 중…</p>" }} />
      </section>
      <script src="/offline.js" async />
    </main>
  );
}
