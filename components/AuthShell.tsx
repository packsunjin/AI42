import { Check } from "lucide-react";

const POINTS = ["누가 몇 글자를 썼는지 자동으로 세요", "AI는 제안만, 넣을지는 모둠원이 정해요", "생기부 바이트를 쓰는 동안 세어 줘요"];

/** 로그인·가입 화면 틀 */
export default function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth">
      <div className="auth-side">
        <div className="auth-desks" aria-hidden>
          <span />
          <span />
          <span />
          <span />
        </div>
        <h2>무임승차 없는 모둠 과제</h2>
        <p>같이 쓰는 문서에서 누가 무엇을 했는지 그대로 남아요. 선생님께 낼 때 기여도 보고서 한 장이면 끝나요.</p>
        <ul className="auth-points">
          {POINTS.map((p) => (
            <li key={p}>
              <Check size={16} strokeWidth={3} aria-hidden /> {p}
            </li>
          ))}
        </ul>
      </div>
      <div className="auth-card">{children}</div>
    </main>
  );
}
