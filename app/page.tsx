import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { currentUser } from "@/lib/auth";
import { LIMITS, PASS, serverAiEnabled } from "@/lib/plan";
import Wongoji from "@/components/Wongoji";
import Footer from "@/components/Footer";
import Logo from "@/components/Logo";
import { Contrib, Playground, Suggest, Teacher } from "@/components/landing/Demos";
import { Button } from "@/components/ui/button";
import Galaxy from "@/components/Galaxy";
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
    "과제형 수행평가를 수업 시간에만 해야 한다던데요?",
    "선생님이 '수업' 메뉴에서 수업을 만들고 코드를 주면, 팀장이 모둠을 연결해요. 선생님이 수업 시작~끝을 누른 사이에 쓴 글자는 '수업 중 작성'으로 따로 세서 기여도 보고서와 선생님 화면에 보여요. 선생님은 돈을 내지 않아요.",
  ],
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

const wrap = "mx-auto w-full max-w-6xl px-5";

const SAMPLE = `수업에서 먹이사슬을 배우고 바다 속 미세플라스틱이 궁금해졌다. 플랑크톤이 미세플라스틱을 먹고, 물고기가 플랑크톤을 먹으면서 먹이사슬을 따라 미세플라스틱이 쌓인다.
비커 세 개에 물벼룩을 넣고 미세플라스틱 농도를 다르게 하여 실험했다. 농도가 높을수록 물벼룩이 미세플라스틱을 더 많이 먹었다. 물벼룩 실험은 세 번 반복했다.
해양 생태계를 지키려면 미세플라스틱 배출을 줄이는 정책이 필요하다. 하수 처리장 필터 기술도 조사했다. 필터 기술과 정책을 함께 비교했다.
실험 결과 먹이사슬 위쪽 생물일수록 축적이 많았다. 플랑크톤 실험을 더 해 보고 싶다. 해양 생태계 보전에 관심이 생겼다.`;

const COMPARE: [string, string, string][] = [
  ["같이 쓰기", "됨", "됨 (모둠 채팅, 댓글, 파일 같이)"],
  ["누가 몇 자 썼는지", "버전 기록을 하나씩 열어 봐야 함", "사람별로 자동으로 세서 표로 뽑아 줌"],
  ["AI가 쓴 글", "사람이 쓴 것과 구분 안 됨", "AI 제안은 따로 세고, AI 활용 내역을 만들어 줌"],
  ["NEIS 바이트", "직접 계산", "항목별 한도에 맞춰 바로 셈"],
  ["생기부에 못 쓰는 말", "없음", "교외 대회, 어학 점수 등을 빨간 줄로"],
  ["수업 시간 안에 쓴 글", "알 수 없음", "선생님이 수업 시작~끝을 누르면 따로 셈"],
  ["보고서 틀", "직접 만들기", "주제 탐구, 실험, 독서, 세특 자기평가서"],
];

export default async function Home() {
  if (await currentUser()) redirect("/teams");
  const free = [`문서 ${LIMITS.free.docs}개`, `공동 문서, 채팅, 자료실 (파일 ${LIMITS.free.fileMB}MB)`, "바이트 계산, 기재 주의 검사", "내 API 키로 AI 쓰기", "기여도 보고서 화면 보기"];
  const pass = ["문서 제한 없음", `파일 ${LIMITS.pass.fileMB}MB까지`, "기여도 보고서 인쇄, 엑셀로 받기", "선생님 초대 (읽기 전용)", ...(serverAiEnabled() ? ["API 키 없이 AI 쓰기"] : [])];

  return (
    <main className="m-0 max-w-none p-0">
      <section className="relative overflow-hidden">
        <div className={`${wrap} relative grid items-center gap-14 pt-14 pb-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:pt-20 lg:pb-28`}>
          <div>
            <p className="m-0 mb-6 inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-ink-2 shadow-[0_0_0_1px_var(--color-border)]">
              <Logo size={16} word={false} /> 생기부 모둠 과제를 같이 쓰는 곳
            </p>
            <h1 className="m-0 text-[46px] font-extrabold leading-[1.08] tracking-[-0.055em] text-ink sm:text-[64px] lg:text-[76px]">
              무임승차 없는
              <br />
              모둠 과제
            </h1>
            <p className="mt-7 mb-0 max-w-[30em] text-lg leading-relaxed text-ink-2">
              같이 쓰는 문서에서 누가 몇 글자를 썼는지, 누구의 AI가 무엇을 고쳤는지 그대로 남아요. 생기부 바이트는 쓰는 동안
              세어 줘요.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/signup">무료로 모둠 만들기</Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/login">로그인</Link>
              </Button>
            </div>
            <p className="mt-4 mb-0 text-sm text-muted-foreground">카드 등록 없이 바로 써요.</p>
          </div>
          <div className="hero-desks">
            <span aria-hidden className="desk d1" />
            <span aria-hidden className="desk d2" />
            <span aria-hidden className="desk d3" />
            <span aria-hidden className="desk d4" />
            <div className="hero-sheet">
              <Wongoji />
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-white">
        <div className={`${wrap} flex flex-wrap items-center gap-x-6 gap-y-2 py-5 text-sm`}>
          <span className="font-bold text-ink">2026학년도 기재요령 한도</span>
          {ITEMS.map(([k, v]) => (
            <span key={k} className="whitespace-nowrap">
              <b>{k}</b> <span className="text-muted-foreground">{v}</span>
            </span>
          ))}
        </div>
      </section>

      <section className="bg-[#1e1e1e] py-20 text-white">
        <div className={wrap}>
          <h2 className="m-0 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">쓴 글이 별자리가 돼요</h2>
          <p className="mt-3 mb-8 max-w-2xl text-lg text-white/65">
            많이 쓴 말은 큰 별, 같은 문장에 나온 말은 별자리 선. 진로를 넣으면 가운데에 진로 별이 뜨고, 아직 안 이어진 생각은
            점선으로 짚어 줘요. AI로 분석하면 생각 묶음에 이름을 붙이고 다음 탐구 질문까지 추천해요.
          </p>
          <Galaxy text={SAMPLE} width={1200} height={600} max={26} goal="해양 생태" />
          <p className="mt-3 mb-0 text-sm text-white/45">끌어서 돌려 보세요. 모둠 전체 우주에서는 누가 어떤 생각을 맡았는지 색으로 보여요.</p>
        </div>
      </section>

      <section className={`${wrap} py-20`}>
        <h2 className="m-0 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">세특 재료, 여기에 직접 써 보세요</h2>
        <p className="mt-3 mb-8 max-w-2xl text-lg text-muted-foreground">
          항목을 고르면 한도가 바뀌고, NEIS처럼 바이트를 세요. 교외 대회, 어학 점수, 대학 이름처럼 생기부에 못 쓰는 말은 빨간 줄로
          짚어 줘요.
        </p>
        <Playground />
      </section>

      <section className="bg-secondary/70 py-20">
        <div className={wrap}>
          <h2 className="m-0 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">&quot;나도 했어&quot; 대신 기록이 남아요</h2>
          <p className="mt-3 mb-8 max-w-2xl text-lg text-muted-foreground">
            숫자는 앱이 자동으로 센 거라 누구도 손댈 수 없어요. 과제가 끝나면 그대로 뽑아 선생님께 내요.
          </p>
          <div className="grid gap-5 lg:grid-cols-2">
            <Contrib />
            <Suggest />
            <Teacher />
          </div>
        </div>
      </section>

      <section className={`${wrap} py-20`}>
        <h2 className="m-0 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">구글 문서에서 쓰던 그대로 옮겨 오세요</h2>
        <p className="mt-3 mb-8 max-w-2xl text-lg text-muted-foreground">
          구글 문서에서 .docx로 받거나 한글에서 .hwpx로 저장해 새 문서를 만들 때 넣으면 끝이에요. 가져온 글은 누구의 기여로도 세지 않아요.
        </p>
        <div className="max-w-4xl overflow-x-auto rounded-2xl bg-white">
          <table className="w-full border-collapse text-left text-[15px]">
            <thead className="bg-secondary">
              <tr>
                <th className="p-3 text-left font-semibold"></th>
                <th className="p-3 text-left font-semibold">구글 문서</th>
                <th className="p-3 text-left font-semibold text-primary">모둠</th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map(([what, g, m]) => (
                <tr key={what} className="border-t border-border">
                  <td className="p-3 text-left font-medium">{what}</td>
                  <td className="p-3 text-left font-normal whitespace-normal text-muted-foreground">{g}</td>
                  <td className="p-3 text-left font-semibold whitespace-normal">{m}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={`${wrap} py-20`}>
        <h2 className="m-0 text-3xl font-bold tracking-tight sm:text-4xl">요금</h2>
        <p className="mt-3 mb-8 text-lg text-muted-foreground">모둠 하나 단위로 한 번만 결제해요. 자동 결제는 없어요.</p>
        <div className="grid max-w-4xl gap-5 md:grid-cols-2">
          <Card className="p-7">
            <div className="text-sm font-semibold text-muted-foreground">무료</div>
            <div className="text-4xl font-bold tracking-tight">0원</div>
            <ul className="m-0 flex flex-1 list-none flex-col gap-2.5 p-0 text-[15px]">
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
            <div className="text-4xl font-bold tracking-tight">
              {PASS.price.toLocaleString()}원
              <span className="ml-2 text-base font-medium text-white/60">모둠 하나, {PASS.days}일</span>
            </div>
            <ul className="m-0 flex flex-1 list-none flex-col gap-2.5 p-0 text-[15px]">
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

      <section className={`${wrap} pb-20`}>
        <h2 className="m-0 mb-6 text-3xl font-bold tracking-tight sm:text-4xl">자주 묻는 질문</h2>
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

      <div className={wrap}>
        <Footer />
      </div>
    </main>
  );
}
