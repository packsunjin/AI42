import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";

const FEATURES = [
  ["📝", "실시간 공동 문서", "구글 문서처럼 여러 명이 동시에 써요. 한글 입력도 끊기지 않아요."],
  ["🤖", "팀원 각자의 AI", "내 Claude를 연결하면 AI가 문서를 읽고 수정을 제안해요. 반영은 사람이 결정해요."],
  ["💬", "팀 채팅 · 자료실", "카톡방, 드라이브 따로 쓸 필요 없이 한 곳에서 이야기하고 자료를 모아요."],
  ["📊", "자동 기여도 보고서", "누가 무엇을 얼마나 했는지 기록이 쌓여요. 인쇄하거나 엑셀로 받아요."],
  ["👩‍🏫", "선생님 보기", "선생님 초대 코드로 들어오면 진행 상황을 실시간으로 읽기만 할 수 있어요."],
  ["🔒", "AI 기록 분리", "AI가 한 일은 사람이 한 일과 따로 표시돼서 생기부에 정직하게 쓸 수 있어요."],
];

export default async function Home() {
  if (await currentUser()) redirect("/teams");
  return (
    <main>
      <section className="hero">
        <span className="badge badge-brand">생기부 팀 프로젝트 전용 워크스페이스</span>
        <h1 style={{ marginTop: 18 }}>
          팀플은 함께,
          <br />
          <span className="grad-text">AI는 각자 데려오기</span>
        </h1>
        <p className="lead">
          문서 · 채팅 · 자료 · 팀원들의 AI를 한 공간에. 누가 얼마나 했는지는 자동으로 기록돼요.
        </p>
        <div className="row">
          <Link href="/signup" className="btn btn-primary btn-lg">
            무료로 시작하기
          </Link>
          <Link href="/login" className="btn btn-lg">
            로그인
          </Link>
        </div>
      </section>

      <div className="features">
        {FEATURES.map(([icon, title, body]) => (
          <div key={title} className="card">
            <span className="icon">{icon}</span>
            <h3>{title}</h3>
            <p>{body}</p>
          </div>
        ))}
      </div>

      <h2 className="section-title">요금제</h2>
      <p className="section-sub">지금은 모든 기능을 무료로 쓸 수 있어요.</p>
      <div className="pricing">
        <div className="card plan">
          <h3>학생</h3>
          <div className="price">무료</div>
          <ul>
            <li>팀 무제한</li>
            <li>공동 문서 · 채팅 · 자료실</li>
            <li>내 AI 연결</li>
            <li>파일 20MB까지</li>
          </ul>
          <Link href="/signup" className="btn">
            시작하기
          </Link>
        </div>
        <div className="card plan featured">
          <span className="badge badge-brand" style={{ alignSelf: "flex-start" }}>
            추천
          </span>
          <h3>프로</h3>
          <div className="price">
            ₩4,900<small> /월</small>
          </div>
          <ul>
            <li>학생 요금제 전부</li>
            <li>API 키 없이 쓰는 내장 AI</li>
            <li>큰 파일 · 넉넉한 저장공간</li>
            <li>기여도 보고서 PDF 꾸미기</li>
          </ul>
          <span className="btn btn-primary">곧 출시</span>
        </div>
        <div className="card plan">
          <h3>학교</h3>
          <div className="price">문의</div>
          <ul>
            <li>반 · 학년 단위 관리</li>
            <li>선생님 대시보드</li>
            <li>학교 계정 연동</li>
          </ul>
          <span className="btn">곧 출시</span>
        </div>
      </div>
      <p className="footer">© AI42</p>
    </main>
  );
}
