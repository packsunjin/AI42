export const metadata = { title: "인터넷이 끊겼어요 — 글자리" };

/**
 * 인터넷이 끊겼는데 이 기기에 없는 페이지를 열 때 (public/sw.js). 남은 문서 목록은 public/offline.js 가 채운다.
 * 목록 칸은 React 가 다시 그리지 않게 dangerouslySetInnerHTML 로 둔다.
 */
export default function OfflinePage() {
  return (
    <main>
      <div className="page-head">
        <div>
          <h1>인터넷이 끊겼어요</h1>
          <p>인터넷이 되면 다시 열려요.</p>
        </div>
      </div>
      <section className="card">
        <h2>이 기기에서 열 수 있는 문서</h2>
        <div id="offline-docs" dangerouslySetInnerHTML={{ __html: "<p>찾는 중…</p>" }} />
        <p className="muted">여기서 쓴 글은 이 기기에 남았다가 인터넷이 되면 올라가요.</p>
        <button type="button" id="offline-retry" className="btn-sm">
          다시 해 보기
        </button>
      </section>
      <script src="/offline.js" async />
    </main>
  );
}
