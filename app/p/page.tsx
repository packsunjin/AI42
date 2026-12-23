import { CodeForm } from "@/components/Room";

export const metadata = { title: "교실 화면에 띄우기 | 글자리" };

export default function RoomPage() {
  return (
    <main className="narrow room-page">
      <h1>교실 화면에 띄우기</h1>
      <p>글자리 발표 화면에서 &quot;교실 컴퓨터에 띄우기&quot;를 누르면 휴대폰에 숫자가 떠요. 이 컴퓨터에서는 로그인하지 않아도 돼요.</p>
      <CodeForm />
    </main>
  );
}
