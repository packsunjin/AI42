import OpenOutside from "./OpenOutside";

/** 로그인, 가입, 초대 화면 틀: 가운데 한 칸 */
export default function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth">
      <div className="auth-card">
        <OpenOutside />
        {children}
      </div>
    </main>
  );
}
