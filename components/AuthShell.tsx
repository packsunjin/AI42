import { Check } from "lucide-react";
import Logo from "./Logo";
import OpenOutside from "./OpenOutside";

const POINTS = ["빈 곳을 찾아 물어보고, 답을 문장에 넣어요", "한글 파일과 발표 자료까지 나와요", "누가 무엇을 했는지 남아요"];

/** 로그인·가입 화면 틀 */
export default function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth">
      <div className="auth-side">
        <Logo size={92} word={false} />
        <h2>무임승차 없는 모둠 과제</h2>
        <p>AI가 써 준 초안에 우리만 아는 것을 채워서 진짜 우리 보고서로 만들어요.</p>
        <ul className="auth-points">
          {POINTS.map((p) => (
            <li key={p}>
              <Check size={16} strokeWidth={3} aria-hidden /> {p}
            </li>
          ))}
        </ul>
      </div>
      <div className="auth-card">
        <OpenOutside />
        {children}
      </div>
    </main>
  );
}
