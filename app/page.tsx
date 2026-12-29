import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronDown } from "@/components/landing/Icons";
import { currentUser } from "@/lib/auth";
import { LIMITS, PASS, serverAiEnabled } from "@/lib/plan";
import Wongoji from "@/components/Wongoji";
import Footer from "@/components/Footer";
import { Contrib, Playground } from "@/components/landing/Demos";
import { Button } from "@/components/ui/button";
import Draft from "@/components/landing/Draft";
import SkyDemo from "@/components/landing/SkyDemo";
import Film from "@/components/landing/Film";
import Promo from "@/components/landing/Promo";

const FAQ: [string, string][] = [
  ["챗GPT랑 뭐가 달라요?", "챗GPT는 우리 모둠이 한 일을 몰라요. 글자리는 모둠이 실제로 한 일로 쓰고, 2026학년도 기재요령과 대학들이 공개한 학생부종합전형 평가요소로 확인해요."],
  ["AI로 쓴 글을 내도 되나요?", "선생님이 정해요. AI가 보탠 곳은 따로 표시되고 AI 활용 내역으로 남아요."],
  ["한글 파일로 낼 수 있어요?", "한글(.hwpx), 워드, PDF, PPT로 받아요."],
  ["모둠 패스는 누가 사요?", "모둠원 한 명이 사면 모둠 전체가 한 학기 동안 써요. 자동 결제는 없어요."],
  ["휴대폰에서도 되나요?", "브라우저에서 바로 돼요. 홈 화면에 추가하면 앱처럼 열려요."],
];

const SAMPLE = `수업에서 먹이사슬을 배우고 바다 속 미세플라스틱이 궁금해졌다. 플랑크톤이 미세플라스틱을 먹고, 물고기가 플랑크톤을 먹으면서 먹이사슬을 따라 미세플라스틱이 쌓인다.
비커 세 개에 물벼룩을 넣고 미세플라스틱 농도를 다르게 하여 실험했다. 농도가 높을수록 물벼룩이 미세플라스틱을 더 많이 먹었다. 물벼룩 실험은 세 번 반복했다.
해양 생태계를 지키려면 미세플라스틱 배출을 줄이는 정책이 필요하다. 하수 처리장 필터 기술도 조사했다. 필터 기술과 정책을 함께 비교했다.
실험 결과 먹이사슬 위쪽 생물일수록 축적이 많았다. 플랑크톤 실험을 더 해 보고 싶다. 해양 생태계 보전에 관심이 생겼다.`;

export default async function Home() {
  if (await currentUser()) redirect("/teams");
  const free = [`문서 ${LIMITS.free.docs}개`, `같이 쓰기, 채팅, 자료실 (파일 ${LIMITS.free.fileMB}MB)`, "빈 곳 찾기, 질문 연습, 쓰던 AI로 쓰기", "한글, 워드, PDF, PPT로 받기", "바이트 계산, 기재 주의 검사", "기여도 보고서 보기"];
  const pass = ["문서 제한 없음", `파일 ${LIMITS.pass.fileMB}MB까지`, "기여도 보고서 인쇄, 엑셀로 받기", "선생님 초대 (보기와 피드백)", "발표 끝 장에 글자리 표시 없음", ...(serverAiEnabled() ? ["API 키 없이 AI 쓰기"] : [])];

  return (
    <main className="land">
      {/* 첫 장면: 원고지 도시 영상 위에 제목, 옆(폰은 아래)에 소개 영상 */}
      <section className="hero-sky">
        <Film />
        <div className="land-wrap hero-sky-copy">
          <div className="hero-text">
            <h1>
              네 명의 글이
              <br />
              별자리가 된다
            </h1>
            <p className="hero-lede">우리가 한 일로 쓰는 생기부 모둠 보고서</p>
            <div className="hero-cta">
              <Button asChild variant="highlight" size="lg">
                <Link href="/signup">무료로 모둠 만들기</Link>
              </Button>
            </div>
          </div>
          <Promo />
        </div>
      </section>

      <section className="land-wrap land-sec" id="draft">
        <h2 className="big-h2">AI 초안에는 우리가 없어요</h2>
        <Draft />
      </section>

      <section className="land-wrap land-sec land-split">
        <h2 className="big-h2">
          한 문서에
          <br />
          네 명의 글자
        </h2>
        <Wongoji />
      </section>

      <section className="sky-band">
        <div className="sky-band-map">
          <SkyDemo text={SAMPLE} goal="해양 생태" />
        </div>
        <div className="land-wrap sky-band-copy">
          <h2 className="big-h2">많이 쓴 말일수록 큰 별</h2>
        </div>
      </section>

      <section className="land-wrap land-sec">
        <h2 className="big-h2">생기부에 못 쓰는 말은 빨간 줄</h2>
        <Playground />
        <p className="land-note">2026학년도 학교생활기록부 기재요령 기준</p>
      </section>

      <section className="land-wrap land-sec">
        <h2 className="big-h2">“나도 했어” 대신 기록이 남아요</h2>
        <Contrib />
      </section>

      <section className="land-wrap land-sec" id="price">
        <h2 className="big-h2">요금</h2>
        <div className="price">
          <div>
            <h3>무료</h3>
            <p className="price-num">0원</p>
            <ul>
              {free.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
          <div className="is-pass">
            <h3>모둠 패스</h3>
            <p className="price-num">
              {PASS.price.toLocaleString()}원<small>모둠 하나, 한 학기</small>
            </p>
            <ul>
              {pass.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        </div>
        <p className="land-note">한 번 결제, 자동 결제 없음</p>
      </section>

      <section className="land-wrap land-sec">
        <h2 className="big-h2">자주 묻는 질문</h2>
        <div className="faq-list">
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronDown aria-hidden />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="final-sky">
        <img src="/intro/end.jpg" alt="" loading="lazy" />
        <div className="land-wrap">
          <h2>
            다음 모둠 과제는
            <br />
            처음부터 공평하게
          </h2>
          <Button asChild variant="highlight" size="lg">
            <Link href="/signup">무료로 모둠 만들기</Link>
          </Button>
        </div>
      </section>

      <div className="land-wrap">
        <Footer />
      </div>
    </main>
  );
}
