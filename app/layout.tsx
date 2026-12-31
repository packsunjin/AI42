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
import { archivedTeamIds } from "@/lib/school";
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
import { DemoProvider } from "@/components/Demo";
import { CALM_FIRST, HOLD_SUBMIT } from "@/lib/first";
import { OG_IMAGE, SITE } from "@/lib/seo";

/** 접어 둔 왼쪽 줄은 그리기 전에 접는다 (components/AppNav.tsx) */
const SIDE_FIRST = `try{if(localStorage.getItem("geuljari-side")==="fold")document.documentElement.dataset.side="fold"}catch(e){}`;
/** 문서 옆 칸(접기, 너비)과 왼쪽 줄에서 접어 둔 모둠도 그리기 전에 (components/DocEditor.tsx, AppNav.tsx). 모둠은 AppNav 가 읽고 나면 지운다 */
const DOC_FIRST = `try{var d=document.documentElement,s=localStorage;if(s.getItem("doc-side")==="0")d.dataset.docSide="0";var w=+s.getItem("doc-side-w");if(w>=260&&w<=520)d.style.setProperty("--doc-side-w",w+"px");var t=JSON.parse(s.getItem("geuljari-shut")||"[]");if(t.length){var c=document.createElement("style");c.id="shut-first";c.textContent=t.map(function(i){i=+i;return'.app-team[data-team="'+i+'"] .app-team-docs{display:none}.app-team[data-team="'+i+'"] .app-team-fold svg{transform:rotate(-90deg)}'}).join("");document.head.appendChild(c)}}catch(e){}`;

export const metadata: Metadata = {
  title: "글자리: 무임승차 없는 모둠 과제",
  description:
    "AI가 써 준 초안에서 빈 곳을 찾아 물어봐요. 답하면 우리 보고서가 되고, 한글 파일과 발표 자료까지 나와요. 누가 무엇을 했는지도 남아요.",
  applicationName: "글자리",
  // 단톡방에 링크를 붙이면 제목과 그림이 뜬다 (그림: public/og.jpg, lib/seo.ts). 주소는 SITE_URL 이나 Render 가 넣어 준다
  metadataBase: new URL(SITE),
  openGraph: { siteName: "글자리", locale: "ko_KR", type: "website", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [OG_IMAGE.url] },
  // 로그인하고 쓰는 화면은 검색에 안 나오게. 로그인 없이 보는 화면은 publicMeta 로 켠다
  robots: { index: false, follow: false },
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
        <script dangerouslySetInnerHTML={{ __html: DOC_FIRST }} />
      </head>
      <body className={user ? "is-app" : undefined}>
        <ScrollTop />
        <ServiceWorker />
        <NetError />
        <Calm />
        <Ready />
        <DemoProvider demo={!!user?.demo}>
        {user ? (
          <AppNav name={user.name} email={user.email} unread={unreadCount(user.id)} teams={listTeams(user.id).filter((t) => !t.archived_at).map((t) => ({ id: t.id, name: t.name, color: memberColor(t.name), owner: t.owner_id === user.id, description: t.description ?? "" }))} docs={((off) => recentDocs(user.id).filter((d) => !off.has(d.team_id)))(archivedTeamIds(user.id))} />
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
        {user?.demo && (
          <p className="ui-banner demo-bar no-print" role="status">
            <span>둘러보기 중, 가입하면 우리 모둠을 만들 수 있어요</span>
            {/* <a>: Link 는 미리 불러오다 둘러보기를 끝낼 수 있다 */}
            <a href="/demo?out=1" className="btn btn-primary btn-sm">
              가입
            </a>
          </p>
        )}
        {children}
        </DemoProvider>
        <Toast />
        <Tips />
        {user && <Keys />}
        <Burst />
        <Sky />
      </body>
    </html>
  );
}
