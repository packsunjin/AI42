import Link from "next/link";
import Logo from "./Logo";
import OpenOutside from "./OpenOutside";

/** 로그인, 가입, 초대 화면 틀: 가운데 한 칸. bare 면 위쪽 메뉴 없이 로고만 위에 */
export default function AuthShell({ children, bare = false }: { children: React.ReactNode; bare?: boolean }) {
  return (
    <main className={bare ? "auth is-bare" : "auth"}>
      {bare && (
        <Link href="/" className="auth-logo" aria-label="글자리 처음으로">
          <Logo size={36} word={false} />
        </Link>
      )}
      <div className="auth-card">
        <OpenOutside />
        {children}
      </div>
    </main>
  );
}
