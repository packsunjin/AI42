"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * 로그인 안 한 사람의 위쪽 메뉴. 초대 링크 화면(/j/…)에서는 여기를 눌러도 초대를 잃지 않게
 * 로그인한 뒤 그 화면으로 돌아오고, 가입은 화면 가운데 칸으로만 한다 (위쪽 "가입하기"로 가입하면 모둠에 안 들어가졌다)
 */
export default function GuestNav() {
  const path = usePathname() ?? "";
  const invite = path.startsWith("/j/");
  return (
    <>
      <Link href={invite ? `/login?next=${encodeURIComponent(path)}` : "/login"}>로그인</Link>
      {!invite && (
        <Link href="/signup" className="btn btn-primary btn-sm">
          가입하기
        </Link>
      )}
    </>
  );
}
