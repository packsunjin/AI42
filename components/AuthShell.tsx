/** 로그인·가입 화면 틀 */
export default function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth">
      <div className="auth-side">
        <h2>무임승차 없는 모둠 과제</h2>
        <p>
          같이 쓰는 문서에서 누가 몇 글자를 썼는지, 누구의 AI가 무엇을 고쳤는지 그대로 남아요. 선생님께 낼 때 기여도
          보고서 한 장이면 끝나요.
        </p>
      </div>
      <div className="auth-card">{children}</div>
    </main>
  );
}
