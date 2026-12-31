/** 결제사 승인을 기다리는 동안 (몇 초) */
export default function PayChecking() {
  return (
    <main className="ui-page is-narrow pay" aria-busy="true">
      <h1>결제를 확인하고 있어요</h1>
      <p role="status">창을 닫거나 다시 결제하지 마세요.</p>
    </main>
  );
}
