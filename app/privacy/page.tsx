import { BUSINESS } from "@/lib/business";
import Footer from "@/components/Footer";

export const metadata = { title: "개인정보처리방침 — 글자리" };

export default function Privacy() {
  return (
    <main className="legal">
      <h1>개인정보처리방침</h1>
      <h2>모으는 정보</h2>
      <p>이름, 이메일, 비밀번호(암호화해서 저장), 글자리에 쓴 글과 파일, 활동 기록, 결제 기록(카드 번호는 결제사만 가지고 우리는 저장하지 않아요).</p>
      <h2>쓰는 곳</h2>
      <p>로그인, 모둠 기능, 기여도 보고서, 결제 확인과 환불, 문의 답변에만 써요. 광고에 쓰거나 팔지 않아요.</p>
      <h2>맡기는 곳</h2>
      <p>결제: 토스페이먼츠. 서버와 저장: 클라우드 호스팅 업체, Google Firebase(글, 파일, 계정 정보 보관). 키 없이 쓰는 AI를 쓰면 그 문서 내용이 Anthropic(Claude)으로 보내져요.</p>
      <h2>보관 기간</h2>
      <p>탈퇴할 때까지 보관해요. 탈퇴는 로그인한 뒤 &quot;내 계정&quot;에서 바로 할 수 있어요. 이름, 이메일, 비밀번호, 질문 연습에서 한 답은 그 자리에서 지우고, 모둠에 같이 쓴 글은 이름 없이 남아요. 단, 결제 기록은 전자상거래법에 따라 5년 보관해요.</p>
      <h2>만 14세 미만</h2>
      <p>만 14세 미만은 법정대리인의 동의를 받아야 가입할 수 있어요.</p>
      <h2>문의</h2>
      <p>개인정보 보호책임자: {BUSINESS.owner}, {BUSINESS.email}</p>
      <Footer />
    </main>
  );
}
