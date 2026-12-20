import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { currentUser } from "@/lib/auth";
import Avatar from "@/components/Avatar";
import { logout } from "./actions";

export const metadata: Metadata = {
  title: "AI42 — 팀 프로젝트를 AI와 함께",
  description: "생기부 팀 프로젝트를 위한 협업 공간. 실시간 공동 문서, 팀 채팅, 자료실, 팀원 각자의 AI, 자동 기여도 보고서.",
  applicationName: "AI42",
  appleWebApp: { capable: true, title: "AI42", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#4f46e5",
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
            <Link href={user ? "/teams" : "/"} className="logo">
              <span className="logo-mark">42</span>
              AI42
            </Link>
            <nav className="nav">
              {user ? (
                <>
                  <Link href="/teams">내 팀</Link>
                  <Link href="/settings">내 AI 연결</Link>
                  <form action={logout}>
                    <span className="me">
                      <Avatar name={user.name} />
                      <span className="name">{user.name}</span>
                    </span>
                    <button type="submit" className="btn-ghost btn-sm">
                      로그아웃
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <Link href="/login">로그인</Link>
                  <Link href="/signup" className="btn btn-primary btn-sm">
                    무료로 시작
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
