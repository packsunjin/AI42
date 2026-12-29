import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import "./styles/app.css";
import "./styles/shell.css";
import "./styles/account.css";
import "./styles/team.css";
import "./styles/editor.css";
import "./styles/outputs.css";
import "./styles/public.css";
import "./styles/origin.css";
import "./styles/record.css";
import "./styles/learn.css";
import { currentUser } from "@/lib/auth";
import Avatar from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { logout } from "./actions";
import Bell from "@/components/Bell";
import Logo from "@/components/Logo";
import { unreadCount } from "@/lib/notify";
import { GraduationCap, LogOut, Plug, Search, Users } from "lucide-react";
import Burst from "@/components/Burst";
import Sky from "@/components/Sky";
import ScrollTop from "@/components/ScrollTop";
import ServiceWorker from "@/components/ServiceWorker";
import NetError from "@/components/NetError";
import Calm from "@/components/Calm";
import Ready from "@/components/Ready";
import GuestNav from "@/components/GuestNav";
import { CALM_FIRST, HOLD_SUBMIT } from "@/lib/first";

export const metadata: Metadata = {
  title: "글자리 — 무임승차 없는 모둠 과제",
  description:
    "AI가 써 준 초안에서 빈 곳을 찾아 물어봐요. 답하면 우리 보고서가 되고, 한글 파일과 발표 자료까지 나와요. 누가 무엇을 했는지도 남아요.",
  applicationName: "글자리",
  // 단톡방에 링크를 붙이면 제목과 그림이 뜬다 (그림: app/opengraph-image.jpg). Render 가 우리 주소를 넣어 준다
  metadataBase: new URL(process.env.RENDER_EXTERNAL_URL || "http://localhost:3000"),
  openGraph: { siteName: "글자리", locale: "ko_KR", type: "website" },
  appleWebApp: { capable: true, title: "글자리", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: CALM_FIRST }} />
        <script dangerouslySetInnerHTML={{ __html: HOLD_SUBMIT }} />
      </head>
      <body>
        <ScrollTop />
        <ServiceWorker />
        <NetError />
        <Calm />
        <Ready />
        <header className="topbar">
          <div className="topbar-in">
            <Link href={user ? "/teams" : "/"} className="logo" aria-label="글자리 처음으로">
              <Logo />
            </Link>
            <nav className="nav">
              {user ? (
                <>
                  <Link href="/teams" aria-label="내 모둠">
                    <Users size={16} aria-hidden className="nav-ic" />
                    <span className="nav-t">내 모둠</span>
                  </Link>
                  <Link href="/classes" aria-label="수업">
                    <GraduationCap size={16} aria-hidden className="nav-ic" />
                    <span className="nav-t">수업</span>
                  </Link>
                  <Link href="/settings" aria-label="AI 연결">
                    <Plug size={16} aria-hidden className="nav-ic" />
                    <span className="nav-t">AI 연결</span>
                  </Link>
                  <Link href="/search" aria-label="찾기">
                    <Search size={16} aria-hidden className="nav-ic" />
                    <span className="nav-t">찾기</span>
                  </Link>
                  <Bell initial={unreadCount(user.id)} />
                  <Link href="/me" className="me" aria-label="내 계정">
                    <Avatar name={user.name} />
                    <span className="name">{user.name}</span>
                  </Link>
                  <form action={logout}>
                    <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground" aria-label="로그아웃">
                      <LogOut size={15} aria-hidden className="nav-ic" />
                      <span className="nav-t">로그아웃</span>
                    </Button>
                  </form>
                </>
              ) : (
                <GuestNav />
              )}
            </nav>
          </div>
        </header>
        {children}
        <Burst />
        <Sky />
      </body>
    </html>
  );
}
