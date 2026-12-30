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
import "./styles/read.css";
import { currentUser } from "@/lib/auth";
import { memberColor } from "@/components/Avatar";
import AppNav from "@/components/AppNav";
import Logo from "@/components/Logo";
import { unreadCount } from "@/lib/notify";
import { listTeams, recentDocs } from "@/lib/teams";
import Burst from "@/components/Burst";
import Sky from "@/components/Sky";
import ScrollTop from "@/components/ScrollTop";
import ServiceWorker from "@/components/ServiceWorker";
import NetError from "@/components/NetError";
import Calm from "@/components/Calm";
import Ready from "@/components/Ready";
import GuestNav from "@/components/GuestNav";
import Toast from "@/components/Toast";
import Tips from "@/components/Tips";
import Keys from "@/components/Keys";
import { CALM_FIRST, HOLD_SUBMIT } from "@/lib/first";

/** 접어 둔 왼쪽 줄은 그리기 전에 접는다 (components/AppNav.tsx) */
const SIDE_FIRST = `try{if(localStorage.getItem("geuljari-side")==="fold")document.documentElement.dataset.side="fold"}catch(e){}`;

export const metadata: Metadata = {
  title: "글자리: 무임승차 없는 모둠 과제",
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
        <script dangerouslySetInnerHTML={{ __html: SIDE_FIRST }} />
      </head>
      <body className={user ? "is-app" : undefined}>
        <ScrollTop />
        <ServiceWorker />
        <NetError />
        <Calm />
        <Ready />
        {user ? (
          <AppNav name={user.name} email={user.email} unread={unreadCount(user.id)} teams={listTeams(user.id).map((t) => ({ id: t.id, name: t.name, color: memberColor(t.name) }))} docs={recentDocs(user.id)} />
        ) : (
          <header className="topbar">
            <div className="topbar-in">
              <Link href="/" className="logo" aria-label="글자리 처음으로">
                <Logo />
              </Link>
              <nav className="nav">
                <GuestNav />
              </nav>
            </div>
          </header>
        )}
        {children}
        <Toast />
        <Tips />
        {user && <Keys />}
        <Burst />
        <Sky />
      </body>
    </html>
  );
}
