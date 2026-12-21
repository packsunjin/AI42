import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "@fontsource/gowun-batang/400.css";
import "@fontsource/gowun-batang/700.css";
import "./globals.css";
import { currentUser } from "@/lib/auth";
import Avatar from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { logout } from "./actions";

export const metadata: Metadata = {
  title: "모둠 — 무임승차 없는 모둠 과제",
  description:
    "같이 쓰는 문서, 모둠 채팅, 자료실, 모둠원 각자의 AI. 누가 무엇을 썼는지는 글자 단위로 기록되고, 생기부 바이트도 바로 세어 줘요.",
  applicationName: "모둠",
  appleWebApp: { capable: true, title: "모둠", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="ko">
      <body>
        <header className="topbar">
          <div className="topbar-in">
            <Link href={user ? "/teams" : "/"} className="logo" aria-label="모둠 처음으로">
              <span className="logo-mark" aria-hidden>
                <span>모</span>
                <span>둠</span>
              </span>
            </Link>
            <nav className="nav">
              {user ? (
                <>
                  <Link href="/teams">내 모둠</Link>
                  <Link href="/classes">수업</Link>
                  <Link href="/settings">AI 연결</Link>
                  <form action={logout}>
                    <span className="me">
                      <Avatar name={user.name} />
                      <span className="name">{user.name}</span>
                    </span>
                    <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground">
                      로그아웃
                    </Button>
                  </form>
                </>
              ) : (
                <>
                  <Link href="/login">로그인</Link>
                  <Link href="/signup" className="btn btn-primary btn-sm">
                    가입하기
                  </Link>
                </>
              )}
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
