import { publicMeta } from "@/lib/seo";

// 검색과 공유 (환불 화면 page.tsx 는 결제 쪽에서 고친다)
export const metadata = publicMeta("/refund", "환불 규정 | 글자리", "모둠 패스 환불 규정: 7일 안에 기능을 쓰지 않았다면 전액 환불, 그 뒤에는 남은 날짜만큼 환불해요.");

export default function RefundLayout({ children }: { children: React.ReactNode }) {
  return children;
}
