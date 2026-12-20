import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { LIMITS, PASS, serverAiEnabled } from "@/lib/plan";
import Wongoji from "@/components/Wongoji";
import Footer from "@/components/Footer";

const POINTS = [
  [
    "항목별 양식",
    "탐구 보고서, 교과 세특 자료, 자율·동아리·진로 기록, 행동특성 참고 자료. 고르면 선생님이 보는 순서대로 칸이 들어가요.",
  ],
  [
    "생기부 바이트를 쓰면서 확인",
    "NEIS처럼 한글 3바이트, 엔터 2바이트로 세요. 세특 500자, 행특 300자처럼 항목 한도를 고르면 넘는 순간 빨개져요.",
  ],
  [
    "기재 주의 표현 검사",
    "교외 대회, 어학 점수, 논문, 대학 이름, 학원처럼 생기부에 못 쓰는 말이 들어가면 바로 짚어 줘요.",
  ],
  [
    "각자의 AI는 제안만",
    "모둠원마다 자기 AI를 데려와요. AI는 빨간펜처럼 고칠 곳만 제안하고, 넣을지는 모둠원이 정해요.",
  ],
  [
    "글자 단위 기여 기록",
    "누가 몇 글자를 쓰고 지웠는지, 누구의 AI 제안이 들어갔는지 날짜별로 남아요. 보고서는 인쇄와 엑셀로 뽑아요.",
  ],
  ["선생님은 읽기 전용으로", "선생님 초대 코드로 들어오면 모둠이 쓰는 과정을 실시간으로 볼 수 있어요. 고칠 수는 없어요."],
];

const FAQ = [
  [
    "AI가 쓴 글이 생기부 재료에 들어가도 되나요?",
    "AI는 문서를 직접 고칠 수 없고 제안만 해요. 수락된 글자는 기여도 보고서에 'AI 제안'으로 따로 표시되니, 누가 직접 썼는지 감출 수 없어요. 선생님이 AI 사용을 어디까지 허용하는지는 꼭 먼저 확인하세요.",
  ],
  [
    "바이트 수는 NEIS와 똑같나요?",
    "한글 3바이트, 영문·숫자·공백 1바이트, 엔터 2바이트로 세요. 항목별 한도는 2026학년도 기재요령을 기준으로 넣었지만 학교마다 다를 수 있어요.",
  ],
  [
    "모둠 패스는 누가 사요?",
    `모둠원 한 명이 사면 모둠 전체가 ${PASS.days}일 동안 써요. ${PASS.price.toLocaleString()}원이고 자동 결제는 없어요.`,
  ],
  ["휴대폰에서도 되나요?", "브라우저에서 바로 되고, '홈 화면에 추가'를 누르면 앱처럼 열려요."],
];

export default async function Home() {
  if (await currentUser()) redirect("/teams");
  return (
    <main className="landing">
      <section className="hero">
        <div>
          <h1>
            무임승차 없는
            <br />
            모둠 과제
          </h1>
          <p className="lead">
            같이 쓰는 문서에서 누가 몇 글자를 썼는지, 누구의 AI가 무엇을 고쳤는지 그대로 남아요. 생기부 바이트는 쓰는
            동안 세어 줘요.
          </p>
          <div className="row">
            <Link href="/signup" className="btn btn-primary btn-lg">
              모둠 만들기
            </Link>
            <Link href="/login" className="btn btn-lg btn-ghost">
              로그인
            </Link>
          </div>
          <p className="hero-note">가입은 무료예요. 카드 등록 없이 바로 써요.</p>
        </div>
        <Wongoji />
      </section>

      <section className="section">
        <h2>선생님께 낼 생기부 재료를 한곳에서</h2>
        <p className="sub">
          세특과 창체 기록은 선생님이 쓰지만, 그 재료는 모둠이 만들어요. 쓰는 동안 필요한 것들을 넣었어요.
        </p>
        <div className="points">
          {POINTS.map(([t, d]) => (
            <div key={t}>
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section report-demo">
        <div>
          <h2 style={{ fontFamily: "var(--serif)", fontSize: 30 }}>&quot;나도 했어&quot; 대신 기록</h2>
          <p className="sub" style={{ color: "var(--ink-2)" }}>
            과제가 끝나면 기여도 보고서를 뽑아 선생님께 내요. 숫자는 앱이 자동으로 센 것이라 누구도 손댈 수 없어요.
          </p>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>이름</th>
                <th>활동한 날</th>
                <th>직접 쓴 글자</th>
                <th>AI 제안 반영</th>
                <th>댓글</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>민수</td>
                <td>9</td>
                <td>1,284</td>
                <td>96</td>
                <td>14</td>
              </tr>
              <tr>
                <td>지은</td>
                <td>11</td>
                <td>1,530</td>
                <td>0</td>
                <td>21</td>
              </tr>
              <tr>
                <td>서준</td>
                <td>7</td>
                <td>842</td>
                <td>210</td>
                <td>6</td>
              </tr>
              <tr>
                <td>도윤</td>
                <td>1</td>
                <td>12</td>
                <td>0</td>
                <td>0</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <h2>요금</h2>
        <p className="sub">모둠 하나 단위로 한 번만 결제해요. 자동 결제는 없어요.</p>
        <div className="prices">
          <div>
            <h3>무료</h3>
            <div className="price">0원</div>
            <ul>
              <li>문서 {LIMITS.free.docs}개</li>
              <li>공동 문서, 채팅, 자료실 (파일 {LIMITS.free.fileMB}MB)</li>
              <li>바이트 계산, 기재 주의 검사</li>
              <li>내 API 키로 AI 쓰기</li>
              <li>기여도 보고서 화면 보기</li>
            </ul>
            <Link href="/signup" className="btn">
              가입하기
            </Link>
          </div>
          <div>
            <h3>모둠 패스</h3>
            <div className="price">
              {PASS.price.toLocaleString()}원<small> / 모둠 하나, {PASS.days}일</small>
            </div>
            <ul>
              <li>문서 제한 없음</li>
              <li>파일 {LIMITS.pass.fileMB}MB까지</li>
              <li>기여도 보고서 인쇄, 엑셀로 받기</li>
              <li>선생님 초대 (읽기 전용)</li>
              {serverAiEnabled() && <li>API 키 없이 AI 쓰기</li>}
            </ul>
            <Link href="/signup" className="btn btn-primary">
              가입하고 모둠 패스 사기
            </Link>
          </div>
        </div>
      </section>

      <section className="section faq">
        <h2>자주 묻는 질문</h2>
        {FAQ.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>

      <Footer />
    </main>
  );
}
