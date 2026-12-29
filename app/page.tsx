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
  [
    "챗GPT로 쓰면 되지 않나요?",
    "챗GPT는 우리 모둠이 한 일을 몰라요. 글자리는 빈 곳마다 물어서 겪은 일로 채우고, 2026학년도 기재요령과 대학들이 공개한 학생부종합전형 공통 평가요소(학업역량, 진로역량, 공동체역량)에 비춰 빠진 곳을 짚어요.",
  ],
  ["AI로 쓴 글을 내도 되나요?", "어디까지 되는지는 선생님이 정해요. 글자리는 AI가 보탠 곳을 따로 표시하고 'AI 활용 내역'으로 정리해 줘요. 숨기지 말고 같이 내세요."],
  ["쓰던 챗GPT나 제미나이를 계속 써도 되나요?", "네. 우리 모둠 재료를 넣은 부탁글을 만들어 줘요. 쓰던 AI에 붙여 넣고, 받은 글을 다시 가져오면 칸마다 나눠 넣어요."],
  ["한글 파일로 낼 수 있어요?", "완성본에서 한글(.hwpx), 워드, PDF, PPT로 받아요. 표지와 쪽 번호, 표와 그림 번호는 알아서 붙어요."],
  ["구글 문서에서 쓰던 그대로 옮길 수 있어요?", "구글 문서에서 .docx로 받거나 한글에서 .hwpx로 저장해 새 문서에 넣으면 돼요. 가져온 글은 누구의 기여로도 세지 않아요."],
  ["글을 적게 쓴 사람은 어떻게 보여요?", "글자 수가 아니라 한 일로 모아요. 실험이나 촬영처럼 앱 밖에서 한 일도 적고, 다른 모둠원이 맞다고 눌러 줘요."],
  ["수행평가를 수업 시간에만 써야 한다던데요?", "선생님이 수업을 만들고 시작과 끝을 누르면, 수업 시간 안에 쓴 글을 따로 세요. 선생님은 돈을 내지 않아요."],
  ["바이트는 NEIS와 똑같이 세요?", "한글 3바이트, 영문과 숫자와 공백 1바이트, 엔터 2바이트로 세요. 학교마다 한도가 다를 수 있어요."],
  ["모둠 패스는 누가 사요?", `모둠원 한 명이 사면 모둠 전체가 ${PASS.days}일 동안 써요. 자동 결제는 없어요.`],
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
              {PASS.price.toLocaleString()}원<small>모둠 하나, {PASS.days}일</small>
            </p>
            <ul>
              {pass.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        </div>
        <p className="land-note">자동 결제 없이 한 번만 내요. 5명이면 한 사람에 약 1,000원이에요.</p>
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
