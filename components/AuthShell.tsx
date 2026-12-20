/** 로그인·가입 화면 틀: 왼쪽 소개, 오른쪽 폼 */
export default function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth">
      <div className="auth-hero">
        <span className="logo-mark" style={{ background: "rgba(255,255,255,.2)" }}>
          42
        </span>
        <h2>
          팀플의 모든 것을
          <br />한 공간에서
        </h2>
        <ul>
          <li>✓ 여러 명이 동시에 쓰는 공동 문서</li>
          <li>✓ 팀원마다 자기 AI를 데려와 함께 작업</li>
          <li>✓ 기여도 보고서가 자동으로</li>
        </ul>
      </div>
      <div className="auth-box">
        <div className="auth-card">{children}</div>
      </div>
    </main>
  );
}
