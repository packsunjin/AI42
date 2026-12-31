import "next/link"; // 속도: 이 화면 묶음에 Link를 넣는다 (없으면 Next.js가 위쪽 화면의 JS를 같이 실어 보낸다)
import { requireUser } from "@/lib/auth";
import ToSettings from "./ToSettings";

export const dynamic = "force-dynamic";
export const metadata = { title: "설정 | 글자리" };

/** 옛 주소. 설정으로 보낸다 (#bye, #number 도 그 칸으로) */
export default async function MePage() {
  await requireUser("/me");
  return (
    <main className="ui-page is-narrow">
      <ToSettings />
    </main>
  );
}
