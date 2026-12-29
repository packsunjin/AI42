import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, ChevronDown } from "@/components/landing/Icons";
import { currentUser } from "@/lib/auth";
import { LIMITS, PASS, serverAiEnabled } from "@/lib/plan";
import Wongoji from "@/components/Wongoji";
import Footer from "@/components/Footer";
import Logo from "@/components/Logo";
import { Contrib, Playground, Suggest, Teacher } from "@/components/landing/Demos";
import { Button } from "@/components/ui/button";
import Draft from "@/components/landing/Draft";
import SkyDemo from "@/components/landing/SkyDemo";
import Film from "@/components/landing/Film";
import Promo from "@/components/landing/Promo";
import { Card } from "@/components/ui/card";

const ITEMS: [string, string][] = [
  ["교과 세특", "500자"],
  ["자율·자치", "500자"],
  ["동아리", "500자"],
  ["진로", "500자"],
  ["행동특성", "300자"],
  ["탐구 보고서", "한도 없음"],
];

const FAQ = [
  [
    "AI로 쓴 글을 내도 되나요?",
    "어디까지 되는지는 선생님이 정해요. 꼭 먼저 확인하세요. 글자리는 AI가 보탠 내용을 하나씩 물어봐서 겪은 일만 남기게 하고, 어디에 AI를 썼는지 'AI 활용 내역'으로 정리해 줘요. 숨기지 말고 보고서와 같이 내세요.",
  ],
  [
    "쓰던 챗GPT나 제미나이를 계속 써도 되나요?",
    "네. 문서에서 'AI'를 누르면 우리 모둠의 재료를 넣은 부탁글이 나와요. 복사해서 쓰던 AI에 붙여 넣고, 받은 글을 다시 가져오면 칸마다 나눠 넣고 AI가 보탠 것을 물어봐요. 제안만 하는 AI를 문서에 바로 연결할 수도 있어요.",
  ],
  [
    "한글 파일로 낼 수 있어요?",
    "문서의 '완성본'에서 A4 모양을 보고 한글(.hwpx), 워드, PDF로 받아요. 표지, 제목 번호, 표와 그림 번호, 쪽 번호는 알아서 붙어요.",
  ],
  [
    "발표 자료도 만들어 줘요?",
    "문서의 '발표'에서 3분, 5분, 10분을 고르면 장을 나누고 대본과 말할 사람을 정해 줘요. PPT 파일로 받아서 파워포인트나 캔바에서 고칠 수 있고, 발표할 때는 폰이 리모컨이 돼요.",
  ],
  [
    "선생님이 내용을 물어보면 어떡해요?",
    "'질문 연습'이 우리 글에서 나올 만한 질문을 뽑아 줘요. 말로 답하면 글에 적은 숫자나 까닭 가운데 빠뜨린 것을 알려 줘요.",
  ],
  [
    "글을 적게 쓴 사람은 어떻게 보여요?",
    "글자 수가 아니라 한 일로 모아요. 쓴 칸, 모은 자료, 발표는 저절로 세고, 실험이나 촬영처럼 앱 밖에서 한 일은 직접 적어요. 다른 모둠원이 맞다고 눌러 주면 그 이름이 같이 남아요.",
  ],
  [
    "과제형 수행평가를 수업 시간에만 해야 한다던데요?",
    "선생님이 '수업' 메뉴에서 수업을 만들고 코드를 주면, 팀장이 모둠을 연결해요. 선생님이 수업 시작~끝을 누른 사이에 쓴 글자는 '수업 중 작성'으로 따로 세서 기여도 보고서와 선생님 화면에 보여요. 선생님은 돈을 내지 않아요.",
  ],
  [
    "바이트 수는 NEIS와 똑같나요?",
    "한글 3바이트, 영문·숫자·공백 1바이트, 엔터 2바이트로 세요. 항목별 한도는 2026학년도 기재요령을 기준으로 넣었지만 학교마다 다를 수 있어요.",
  ],
  [
    "친구들은 어떻게 들어와요?",
    "초대 링크를 단톡방에 보내면 돼요. 눌러서 이름, 이메일, 비밀번호만 넣으면 바로 우리 모둠이에요. 학교 컴퓨터에서는 휴대폰에 뜬 숫자를 넣어 로그인할 수 있어요.",
  ],
  [
    "모둠 패스는 누가 사요?",
    `모둠원 한 명이 사면 모둠 전체가 ${PASS.days}일 동안 써요. ${PASS.price.toLocaleString()}원이고 자동 결제는 없어요.`,
  ],
  ["휴대폰에서도 되나요?", "브라우저에서 바로 되고, '홈 화면에 추가'를 누르면 앱처럼 열려요."],
];

const wrap = "mx-auto w-full max-w-6xl px-5";

const SAMPLE = `수업에서 먹이사슬을 배우고 바다 속 미세플라스틱이 궁금해졌다. 플랑크톤이 미세플라스틱을 먹고, 물고기가 플랑크톤을 먹으면서 먹이사슬을 따라 미세플라스틱이 쌓인다.
비커 세 개에 물벼룩을 넣고 미세플라스틱 농도를 다르게 하여 실험했다. 농도가 높을수록 물벼룩이 미세플라스틱을 더 많이 먹었다. 물벼룩 실험은 세 번 반복했다.
해양 생태계를 지키려면 미세플라스틱 배출을 줄이는 정책이 필요하다. 하수 처리장 필터 기술도 조사했다. 필터 기술과 정책을 함께 비교했다.
실험 결과 먹이사슬 위쪽 생물일수록 축적이 많았다. 플랑크톤 실험을 더 해 보고 싶다. 해양 생태계 보전에 관심이 생겼다.`;

const COMPARE: [string, string, string][] = [
  ["같이 쓰기", "됨", "됨 (모둠 채팅, 댓글, 파일 같이)"],
  ["초안에 빠진 것", "직접 찾거나 AI에게 따로 물어봐야 함", "빈 곳마다 물어보고, 답을 문장에 넣어 줌"],
  ["누가 무엇을 했는지", "버전 기록을 하나씩 열어 봐야 함", "쓴 칸, 모은 자료, 앱 밖에서 한 일까지 사람별로 모아 줌"],
  ["AI가 쓴 글", "붙여 넣은 사람이 쓴 것으로 남음", "따로 표시하고, AI 활용 내역을 만들어 줌"],
  ["한글 파일", "바로 받을 수 없음", "표지와 쪽 번호까지 맞춘 .hwpx로 받음"],
  ["발표 자료", "슬라이드에서 따로 만들기", "글에서 바로 만들고, 대본과 말할 사람까지 나눔"],
  ["NEIS 바이트", "직접 계산", "항목별 한도에 맞춰 바로 셈"],
  ["생기부에 못 쓰는 말", "없음", "교외 대회, 어학 점수 등을 빨간 줄로"],
  ["수업 시간 안에 쓴 글", "버전 기록의 시각을 맞춰 봐야 함", "선생님이 수업 시작~끝을 누르면 따로 셈"],
  ["학교 보고서 틀", "직접 만들기", "주제 탐구, 실험, 독서, 수행평가, 세특 자기평가서"],
];

export default async function Home() {
  if (await currentUser()) redirect("/teams");
  const free = [`문서 ${LIMITS.free.docs}개`, `같이 쓰기, 채팅, 자료실 (파일 ${LIMITS.free.fileMB}MB)`, "빈 곳 찾기, 질문 연습, 쓰던 AI로 쓰기", "한글, 워드, PDF, PPT로 받기", "바이트 계산, 기재 주의 검사", "기여도 보고서 화면 보기"];
  const pass = ["문서 제한 없음", `파일 ${LIMITS.pass.fileMB}MB까지`, "기여도 보고서 인쇄, 엑셀로 받기", "선생님 초대 (읽기 전용)", "발표 끝 장에 글자리 표시 없음", ...(serverAiEnabled() ? ["API 키 없이 AI 쓰기"] : [])];

  return (
    <main className="m-0 max-w-none p-0">
      {/* 첫 장면: 네 사람의 글자가 선 원고지 도시 위에 큰 제목 */}
      <section className="hero-sky">
        <Film />
        <div className={`${wrap} hero-sky-copy`}>
          <div className="hero-text">
            <p className="hero-kicker">
              <Logo size={16} word={false} /> 무임승차 없는 생기부 모둠 과제
            </p>
            <h1>
              네 명의 글이
              <br />
              별자리가 된다
            </h1>
            <p className="hero-lede">
              AI가 써 준 초안을 넣으면 우리만 아는 것을 물어봐요. 답한 말이 문장이 되고, 한글 파일과 발표 자료까지 나와요. 누가
              무엇을 했는지도 그대로 남아요.
            </p>
            <div className="hero-cta">
              <Button asChild variant="highlight" size="lg">
                <Link href="/signup">무료로 모둠 만들기</Link>
              </Button>
              <Link href="/login" className="hero-login">
                로그인
              </Link>
            </div>
          </div>
          <Promo />
        </div>
      </section>

      <section className={`${wrap} pt-28 pb-10 sm:pt-36`} id="draft">
        <h2 className="big-h2">AI 초안에는 우리가 없어요</h2>
        <p className="big-lede">
          몇 번 쟀는지, 누가 무엇을 했는지는 우리만 알아요. 빈 곳마다 물어볼 테니 짧게 답해 보세요. 답을 누르면 글이 바뀌어요.
        </p>
        <Draft />
      </section>

      <section className={`${wrap} grid grid-cols-1 items-center gap-14 py-28 sm:py-36 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]`}>
        <div>
          <h2 className="big-h2">한 문서에
            <br />
            네 명의 글자
          </h2>
          <p className="big-lede">
            모둠원마다 색이 있어요. 원고지 칸마다 누가 쓴 글자인지 칠해지고, AI가 제안한 글자는 따로 세요. 과제가 끝나면 그대로
            기여도 보고서가 돼요.
          </p>
        </div>
        <Wongoji />
      </section>

      <section className="sky-band">
        <div className="sky-band-map">
          <SkyDemo text={SAMPLE} goal="해양 생태" />
        </div>
        <div className={`${wrap} sky-band-copy`}>
          <h2 className="big-h2">많이 쓴 말이 큰 별이 돼요</h2>
          <p className="big-lede">같은 문장에 나온 말끼리는 선으로 이어져요. 끌어서 돌리고, + 버튼으로 가까이 가 보세요.</p>
        </div>
      </section>

      <section className={`${wrap} py-28 sm:py-36`}>
        <h2 className="big-h2">세특 재료, 여기에 직접 써 보세요</h2>
        <p className="big-lede">
          항목을 고르면 한도가 바뀌고, NEIS처럼 바이트를 세요. 교외 대회, 어학 점수, 대학 이름처럼 생기부에 못 쓰는 말은 빨간 줄로
          짚어 줘요.
        </p>
        <Playground />
        <p className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span className="font-semibold text-ink">2026학년도 기재요령 한도</span>
          {ITEMS.map(([k, v]) => (
            <span key={k} className="whitespace-nowrap">
              <b>{k}</b> <span className="text-muted-foreground">{v}</span>
            </span>
          ))}
        </p>
      </section>

      <section className="bg-secondary/70 py-28 sm:py-36">
        <div className={wrap}>
          <h2 className="big-h2">&quot;나도 했어&quot; 대신 기록이 남아요</h2>
          <p className="big-lede">글자 수로 줄 세우지 않고 무엇을 했는지로 모아요. 과제가 끝나면 그대로 뽑아 선생님께 내요.</p>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Contrib />
            <Suggest />
            <Teacher />
          </div>
        </div>
      </section>

      <section className={`${wrap} py-28 sm:py-36`}>
        <h2 className="big-h2">구글 문서에서 쓰던 그대로 옮겨 오세요</h2>
        <p className="big-lede">
          구글 문서에서 .docx로 받거나 한글에서 .hwpx로 저장해 새 문서를 만들 때 넣으면 끝이에요. 가져온 글은 누구의 기여로도 세지 않아요.
        </p>
        <div className="max-w-4xl overflow-x-auto rounded-2xl bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-secondary">
              <tr>
                <th className="p-3 text-left font-semibold"></th>
                <th className="p-3 text-left font-semibold">구글 문서</th>
                <th className="p-3 text-left font-semibold text-primary">글자리</th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map(([what, g, m]) => (
                <tr key={what} className="border-t border-border">
                  <td className="p-3 text-left font-normal">{what}</td>
                  <td className="p-3 text-left font-normal whitespace-normal text-muted-foreground">{g}</td>
                  <td className="p-3 text-left font-semibold whitespace-normal">{m}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={`${wrap} py-28 sm:py-36`}>
        <h2 className="big-h2">요금</h2>
        <p className="big-lede">모둠 하나 단위로 한 번만 결제해요. 자동 결제는 없어요.</p>
        <div className="grid max-w-4xl grid-cols-1 gap-5 md:grid-cols-2">
          <Card className="p-7">
            <div className="text-sm font-semibold text-muted-foreground">무료</div>
            <div className="text-[40px] leading-none font-extrabold tracking-tight">0원</div>
            <ul className="m-0 flex flex-1 list-none flex-col gap-2.5 p-0 text-sm">
              {free.map((x) => (
                <li key={x} className="flex gap-2">
                  <Check className="mt-1 size-4 shrink-0 text-ok" /> {x}
                </li>
              ))}
            </ul>
            <Button asChild variant="outline" size="lg">
              <Link href="/signup">무료로 시작하기</Link>
            </Button>
          </Card>
          <Card className="relative border-board bg-board p-7 text-white">
            <div className="text-sm font-semibold text-hl">모둠 패스</div>
            <div className="text-[40px] leading-none font-extrabold tracking-tight">
              {PASS.price.toLocaleString()}원
              <span className="ml-2 text-base font-normal text-white/60">모둠 하나, {PASS.days}일</span>
            </div>
            <ul className="m-0 flex flex-1 list-none flex-col gap-2.5 p-0 text-sm">
              {pass.map((x) => (
                <li key={x} className="flex gap-2">
                  <Check className="mt-1 size-4 shrink-0 text-hl" /> {x}
                </li>
              ))}
            </ul>
            <p className="m-0 text-sm text-white/60">5명이 나누면 한 사람당 약 1,000원.</p>
            <Button asChild variant="highlight" size="lg">
              <Link href="/signup">가입하고 모둠 패스 사기</Link>
            </Button>
          </Card>
        </div>
      </section>

      <section className={`${wrap} pb-28 sm:pb-36`}>
        <h2 className="big-h2 mb-10">자주 묻는 질문</h2>
        <div className="max-w-3xl divide-y divide-border border-y border-border">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group py-1">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-base font-semibold [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-0 mb-4 text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="final-sky">
        <img src="/intro/end.jpg" alt="" loading="lazy" />
        <div className={wrap}>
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

      <div className={wrap}>
        <Footer />
      </div>
    </main>
  );
}
