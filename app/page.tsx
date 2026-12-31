import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronDown } from "@/components/landing/Icons";
import { currentUser } from "@/lib/auth";
import { LIMITS, PASS, serverAiEnabled } from "@/lib/plan";
import Wongoji from "@/components/Wongoji";
import Footer from "@/components/Footer";
import { FAQ } from "@/lib/faq";
import { Contrib, Playground } from "@/components/landing/Demos";
import { Button } from "@/components/ui/button";
import Draft from "@/components/landing/Draft";
import SkyDemo from "@/components/landing/SkyLazy";
import Film from "@/components/landing/Film";
import Promo from "@/components/landing/Promo";
import { keywordGraph } from "@/lib/keywords";
import { publicMeta } from "@/lib/seo";

export const metadata = publicMeta("/", "글자리: 무임승차 없는 모둠 과제", "AI가 써 준 초안에서 빈 곳을 찾아 물어봐요. 답하면 우리 보고서가 되고, 한글 파일과 발표 자료까지 나와요. 누가 무엇을 했는지도 남아요.");

const SAMPLE = `수업에서 먹이사슬을 배우고 바다 속 미세플라스틱이 궁금해졌다. 플랑크톤이 미세플라스틱을 먹고, 물고기가 플랑크톤을 먹으면서 먹이사슬을 따라 미세플라스틱이 쌓인다.
비커 세 개에 물벼룩을 넣고 미세플라스틱 농도를 다르게 하여 실험했다. 농도가 높을수록 물벼룩이 미세플라스틱을 더 많이 먹었다. 물벼룩 실험은 세 번 반복했다.
해양 생태계를 지키려면 미세플라스틱 배출을 줄이는 정책이 필요하다. 하수 처리장 필터 기술도 조사했다. 필터 기술과 정책을 함께 비교했다.
실험 결과 먹이사슬 위쪽 생물일수록 축적이 많았다. 플랑크톤 실험을 더 해 보고 싶다. 해양 생태계 보전에 관심이 생겼다.`;

const MORE: [string, string][] = [
  ["발표 연습 녹음", "장마다 걸린 시간, 빠르기, 군말"],
  ["면접 꼬리 질문", "내가 쓴 문장에서 왜, 다른 변인은, 진로는"],
  ["모둠 역할 나누기", "결과 칸을 한 사람이 다 맡지 않게"],
  ["후속 탐구 잇기", "이번 결과에서 다음 탐구 주제로"],
  ["창체 기록", "자율, 동아리, 진로 활동도 한곳에"],
  ["세특 재료", "동기, 과정, 배운 점이 빠졌는지 확인"],
];
const TEACHER = ["수업 하나에 모둠을 모아 한눈에", "보고서마다 바로 피드백, 반영됐는지 표시", "누가 어떤 칸을 썼는지 기록으로", "학생 기록으로 세특 초안, 바이트 맞춰"];
/** 선생님 화면 예시: 모둠마다 네 명이 쓴 몫(%), 피드백 반영 */
const CLASS: [string, number[], number, number][] = [
  ["1모둠", [31, 24, 27, 18], 3, 3],
  ["2모둠", [26, 25, 22, 27], 2, 1],
  ["3모둠", [48, 20, 22, 10], 4, 2],
  ["4모둠", [22, 30, 24, 24], 1, 1],
];
const PRIVATE: [string, string[]][] = [
  ["이 기기에만", ["발표 녹음은 서버로 안 올려요", "글자리 AI는 이 기기에서 돌아요"]],
  ["기본은 꺼짐", ["AI 학습에 글 보내기", "켜도 이름과 학번은 가려요"]],
  ["남기지 않아요", ["카드 번호는 저장하지 않아요", "탈퇴하면 계정과 답한 기록은 바로 지워요"]],
];
/** 별자리 옆에 적는 많이 쓴 말: 별 크기와 같은 셈 */
const TOP = keywordGraph(SAMPLE, 26, "해양 생태")
  .nodes.filter((k) => !k.goal)
  .sort((a, b) => b.n - a.n)
  .slice(0, 4);

export default async function Home() {
  if (await currentUser()) redirect("/teams");
  const free = [`보고서 ${LIMITS.free.docs}개`, `같이 쓰기, 채팅, 자료실 (파일 ${LIMITS.free.fileMB}MB)`, "빈 곳 찾기, 기재 주의 검사, 바이트 계산", "발표 연습 녹음, 면접 꼬리 질문", "창체 기록, 후속 탐구 잇기", "한글, 워드, PDF, PPT로 받기", "기여도 보고서 보기"];
  const per = Math.ceil(PASS.price / 4 / 10) * 10;
  const pass = ["보고서 제한 없음", `파일 ${LIMITS.pass.fileMB}MB까지`, "기여도 보고서 인쇄, 엑셀로 받기", "선생님 초대 (보기와 피드백)", "발표 끝 장에 글자리 표시 없음", ...(serverAiEnabled() ? ["API 키 없이 AI 쓰기"] : [])];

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
              <Button asChild variant="onDark" size="lg">
                <a href="/demo" rel="nofollow">가입 없이 둘러보기</a>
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
          한 보고서에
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
          <h2 className="big-h2">
            많이 쓴 말일수록
            <br />
            큰 별
          </h2>
          <ol className="sky-rank" aria-label="이 글에서 많이 쓴 말">
            {TOP.map((k) => (
              <li key={k.word}>
                <span>{k.word}</span>
                <i style={{ width: `${Math.round((k.n / TOP[0].n) * 100)}%` }} />
                <b>{k.n}번</b>
              </li>
            ))}
          </ol>
          <ul className="sky-key">
            <li className="is-goal">금빛 별은 내 진로</li>
            <li className="is-line">한 문장에 같이 나온 말끼리 이어져요</li>
          </ul>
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

      <section className="land-wrap land-sec" id="more">
        <h2 className="big-h2">
          보고서를 낸 뒤에도
          <br />
          생기부까지
        </h2>
        <ul className="land-grid land-path">
          {MORE.map(([t, d]) => (
            <li key={t}>
              <h3>{t}</h3>
              <p>{d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="land-wrap land-sec land-split" id="teacher">
        <div>
          <h2 className="big-h2">
            선생님 화면은
            <br />
            <mark>무료</mark>
          </h2>
          <ul className="land-list">
            {TEACHER.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
        <figure className="class-peek" aria-label="선생님 화면 예시">
          <figcaption>
            <b>생명과학 2반</b>
            <span>모둠 4개</span>
          </figcaption>
          <table>
            <thead>
              <tr>
                <th scope="col">모둠</th>
                <th scope="col">누가 얼마나</th>
                <th scope="col">피드백 반영</th>
              </tr>
            </thead>
            <tbody>
              {CLASS.map(([t, share, fb, done]) => (
                <tr key={t}>
                  <th scope="row">{t}</th>
                  <td>
                    <span className="peek-bar">
                      {share.map((v, i) => (
                        <i key={i} style={{ flexGrow: v }} />
                      ))}
                    </span>
                  </td>
                  <td>
                    {done}/{fb}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </figure>
      </section>

      <section className="land-wrap land-sec land-split" id="privacy">
        <h2 className="big-h2">
          우리 글은
          <br />
          우리 것
        </h2>
        <div className="keep-list">
          {PRIVATE.map(([h, xs]) => (
            <section key={h}>
              <h3>{h}</h3>
              <ul>
                {xs.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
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
            <p className="price-per">네 명이면 한 명에 {per.toLocaleString()}원 꼴</p>
            <ul>
              {pass.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        </div>
        <p className="land-note">모둠원 한 명이 한 번 결제, 자동 결제 없음. 패스 기능을 쓰기 전이면 7일 안에 전액 환불</p>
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
