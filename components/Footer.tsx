import Link from "next/link";
import { BUSINESS } from "@/lib/business";

export default function Footer() {
  return (
    <footer className="footer">
      <span>글자리</span>
      <Link href="/terms">이용약관</Link>
      <Link href="/privacy">개인정보처리방침</Link>
      <Link href="/refund">환불 규정</Link>
      <span style={{ flexBasis: "100%" }}>
        상호 {BUSINESS.name}, 대표 {BUSINESS.owner}, 사업자등록번호 {BUSINESS.regNo}, 통신판매업 {BUSINESS.mailOrderNo}
      </span>
      <span>
        {BUSINESS.address}, {BUSINESS.email}, {BUSINESS.phone}
      </span>
    </footer>
  );
}
