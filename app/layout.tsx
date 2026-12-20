import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { currentUser } from "@/lib/auth";
import { logout } from "./actions";

export const metadata: Metadata = {
  title: "AI42 워크스페이스",
  description: "생기부 프로젝트 팀을 위한 협업 공간",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="ko">
      <body>
        <header className="topbar">
          <Link href={user ? "/teams" : "/login"} className="brand">AI42 워크스페이스</Link>
          {user && (
            <div className="who">
              <span>{user.name}</span>
              <form action={logout}>
                <button className="ghost" type="submit">로그아웃</button>
              </form>
            </div>
          )}
        </header>
        {children}
      </body>
    </html>
  );
}
