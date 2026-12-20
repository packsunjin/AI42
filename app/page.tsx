import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";

const FEATURES = [
  [
    "📝",
    "실시간 공동 문서",
    "구글 문서처럼 여러 명이 동시에 써요. 한글 입력도 끊기지 않아요.",
  ],
  [
    "🤖",
    "팀원 각자의 AI",
    "내 Claude를 연결하면 AI가 문서를 읽고 수정을 제안해요. 반영은 사람이 결정해요.",
  ],
  [
    "💬",
    "팀 채팅 · 자료실",
    "카톡방, 드라이브 따로 쓸 필요 없이 한 곳에서 이야기하고 자료를 모아요.",
  ],
  [
    "📊",
    "자동 기여도 보고서",
    "누가 무엇을 얼마나 했는지 기록이 쌓여요. 인쇄하거나 엑셀로 받아요.",
  ],
  [
    "👩‍🏫",
    "선생님 보기",
    "선생님 초대 코드로 들어오면 진행 상황을 실시간으로 읽기만 할 수 있어요.",
  ],
  [
    "🔒",
    "AI 기록 분리",
    "AI가 한 일은 사람이 한 일과 따로 표시돼서 생기부에 정직하게 쓸 수 있어요.",
  ],
];

const FAQ = [
  [
    "AI가 쓴 글이 생기부에 들어가도 괜찮나요?",
    "AI는 문서를 직접 고칠 수 없고 제안만 해요. 사람이 수락한 글자는 기여도 보고서에 'AI 제안'으로 따로 표시돼서, 누가 직접 썼는지 정직하게 남아요.",
  ],
  [
    "바이트 수는 NEIS와 똑같이 세나요?",
    "한글 3바이트, 영문·숫자·공백 1바이트, 엔터 2바이트로 셉니다. 학교마다 한도가 달라서 한도는 직접 고를 수 있어요.",
  ],
  [
    "선생님도 볼 수 있나요?",
    "팀장이 선생님 초대 코드를 드리면, 선생님은 문서와 채팅을 실시간으로 읽기만 할 수 있어요.",
  ],
  [
    "AI는 어떻게 연결하나요?",
    "문서 화면에 내 Claude API 키를 넣거나, Claude Code 같은 AI를 MCP로 연결하면 돼요. 키는 내 브라우저에만 저장돼요.",
  ],
  [
    "휴대폰에서도 되나요?",
    "네. 브라우저에서 '홈 화면에 추가'를 누르면 앱처럼 쓸 수 있어요.",
  ],
];

export default async function Home() {
  if (await currentUser()) redirect("/teams");
  return (
    <main>
      <section className="hero">
        <span className="badge badge-brand">
          생기부 팀 프로젝트 전용 워크스페이스
        </span>
        <h1 style={{ marginTop: 18 }}>
          팀플은 함께,
          <br />
          <span className="grad-text">AI는 각자 데려오기</span>
        </h1>
        <p className="lead">
          문서 · 채팅 · 자료 · 팀원들의 AI를 한 공간에. 누가 얼마나 했는지는
          자동으로 기록돼요.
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

      <div className="preview" aria-hidden>
        <div className="pv-bar">
          <i />
          <i />
          <i />
          <span>ai42 · 2학년 3반 과학탐구 1조 · 탐구 보고서</span>
        </div>
        <div className="pv-body">
          <div className="pv-doc">
            <div className="pv-status">
              <span className="dot on" /> 저장됨
              <span className="avatars">
                <span
                  className="avatar"
                  style={{ "--h": 245 } as React.CSSProperties}
                >
                  민
                </span>
                <span
                  className="avatar"
                  style={{ "--h": 330 } as React.CSSProperties}
                >
                  지
                </span>
                <span
                  className="avatar"
                  style={{ "--h": 160 } as React.CSSProperties}
                >
                  서
                </span>
              </span>
              <small>3명 보는 중</small>
              <span className="spacer" />
              <b>842 / 1,500 바이트</b>
            </div>
            <div className="pv-meter">
              <span />
            </div>
            <p>
              <b>연구 동기</b> — 바다 생물 기사를 읽고{" "}
              <mark>미세플라스틱이 먹이사슬을 따라 축적되는 과정</mark>에 관심이
              생겨…
            </p>
            <p>
              <b>방법</b> — 비커 3개에 같은 조건을 두고 3번 반복 실험하여
              <span className="pv-cursor">지은</span>
            </p>
          </div>
          <div className="pv-side">
            <div className="pv-card ai">
              <span className="badge badge-ai">민수의 AI</span>
              <p>
                <del>조사함</del> → <ins>직접 실험으로 확인함</ins>
              </p>
              <div className="row">
                <span className="btn btn-primary btn-sm">수락</span>
                <span className="btn btn-sm">거절</span>
              </div>
            </div>
            <div className="pv-card">
              <b>지은</b> <small>방금</small>
              <p>출처를 달아야 할 것 같아!</p>
            </div>
          </div>
        </div>
      </div>

      <div className="features">
        {FEATURES.map(([icon, title, body]) => (
          <div key={title} className="card">
            <span className="icon">{icon}</span>
            <h3>{title}</h3>
            <p>{body}</p>
          </div>
        ))}
      </div>

      <h2 className="section-title">이렇게 써요</h2>
      <p className="section-sub">가입부터 생기부 제출까지 3단계</p>
      <ol className="steps">
        <li className="card">
          <span className="step-n">1</span>
          <h3>팀 만들고 초대</h3>
          <p>팀을 만들면 초대 코드가 나와요. 단톡방에 코드만 보내면 끝.</p>
        </li>
        <li className="card">
          <span className="step-n">2</span>
          <h3>같이 쓰고, AI는 제안만</h3>
          <p>
            문서를 동시에 쓰고, 각자의 AI가 고칠 곳을 제안하면 팀이 골라서
            반영해요.
          </p>
        </li>
        <li className="card">
          <span className="step-n">3</span>
          <h3>바이트 맞추고 보고서 출력</h3>
          <p>
            NEIS 바이트 수를 보면서 다듬고, 기여도 보고서를 PDF·엑셀로 뽑아요.
          </p>
        </li>
      </ol>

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
          <span
            className="badge badge-brand"
            style={{ alignSelf: "flex-start" }}
          >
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
      <h2 className="section-title">자주 묻는 질문</h2>
      <div className="faq">
        {FAQ.map(([q, a]) => (
          <details key={q} className="card">
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>

      <div className="cta">
        <h2>다음 팀플은 AI42에서</h2>
        <p>가입 1분, 카드 등록 없이 바로 시작해요.</p>
        <Link href="/signup" className="btn btn-lg">
          무료로 시작하기 →
        </Link>
      </div>
      <p className="footer">© AI42 · 생기부 팀 프로젝트 워크스페이스</p>
    </main>
  );
}
