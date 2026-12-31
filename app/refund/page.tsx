import { PASS, serverAiEnabled } from "@/lib/plan";
import { BUSINESS } from "@/lib/business";
import Footer from "@/components/Footer";

export const metadata = { title: "환불 규정 — 글자리" };

export default function Refund() {
  return (
    <main className="legal">
      <h1>환불 규정</h1>
      <p>모둠 패스({PASS.price.toLocaleString()}원, {PASS.days}일)는 한 번 결제하는 상품이고 자동으로 다시 결제되지 않아요.</p>
      <h2>전액 환불</h2>
      <p>결제한 날부터 7일 안에, 그 모둠에서 모둠 패스 기능(보고서 4개째 만들기, 큰 파일, 보고서 내보내기, 선생님 초대{serverAiEnabled() && ", 키 없는 AI"})을 쓰지 않았다면 전액 환불해 드려요.</p>
      <h2>부분 환불</h2>
      <p>7일이 지났거나 기능을 썼다면, 남은 날짜만큼 날짜 비율로 계산해 환불해요. 결제 수수료는 빼지 않아요.</p>
      <h2>환불하면</h2>
      <p>그 결제로 늘어난 기간이 바로 없어져요. 추천 코드로 함께 받은 기간도 없어져요. 여러 번 샀다면 마지막 결제부터 환불돼요.</p>
      <h2>미성년자 결제</h2>
      <p>만 19세 미만이 법정대리인 동의 없이 결제했다면 본인 또는 법정대리인이 결제를 취소할 수 있어요.</p>
      <h2>신청 방법</h2>
      <p>
        결제한 사람이 모둠 패스 화면의 &quot;결제 내역&quot;에서 환불을 누르면 바로 처리돼요. 카드사 사정에 따라 취소가 반영되기까지 3~7일이
        걸릴 수 있어요. 버튼으로 안 되면 {BUSINESS.email}로 모둠 이름, 결제한 계정 이메일, 결제일을 보내 주세요. 영업일 3일 안에 처리해요.
      </p>
      <Footer />
    </main>
  );
}
