import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { currentUser } from "@/lib/auth";
import { LIMITS, PASS, serverAiEnabled } from "@/lib/plan";
import Wongoji from "@/components/Wongoji";
import Footer from "@/components/Footer";
import Highlight from "@/components/landing/Highlight";
import { Contrib, Playground, Suggest, Teacher } from "@/components/landing/Demos";
import { Button } from "@/components/ui/button";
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

export default async function Home() {
  if (await currentUser()) redirect("/teams");
  const free = [`문서 ${LIMITS.free.docs}개`, `공동 문서, 채팅, 자료실 (파일 ${LIMITS.free.fileMB}MB)`, "바이트 계산, 기재 주의 검사", "내 API 키로 AI 쓰기", "기여도 보고서 화면 보기"];
  const pass = ["문서 제한 없음", `파일 ${LIMITS.pass.fileMB}MB까지`, "기여도 보고서 인쇄, 엑셀로 받기", "선생님 초대 (읽기 전용)", ...(serverAiEnabled() ? ["API 키 없이 AI 쓰기"] : [])];

  return (
    <main className="m-0 max-w-none p-0">
      <section className="relative overflow-hidden bg-board text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:34px_34px]"
        />
        <div className={`${wrap} relative grid items-center gap-12 py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:py-24`}>
          <div>
            <h1 className="m-0 font-sans text-[44px] font-extrabold leading-[1.12] tracking-[-0.04em] sm:text-6xl lg:text-[68px]">
              <span className="text-ink">
                <Highlight>무임승차 없는</Highlight>
              </span>
              <br />
              모둠 과제
            </h1>
            <p className="mt-6 mb-0 max-w-xl text-lg leading-relaxed text-white/75">
              같이 쓰는 문서에서 누가 몇 글자를 썼는지, 누구의 AI가 무엇을 고쳤는지 그대로 남아요. 생기부 바이트는 쓰는 동안
              세어 줘요.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="highlight" size="lg">
                <Link href="/signup">무료로 모둠 만들기</Link>
              </Button>
              <Button asChild variant="onDark" size="lg">
                <Link href="/login">로그인</Link>
              </Button>
            </div>
            <p className="mt-4 mb-0 text-sm text-white/55">카드 등록 없이 바로 써요.</p>
          </div>
          <div className="text-ink [&_.sheet]:rounded-2xl [&_.sheet]:border-0 [&_.sheet]:shadow-[0_30px_60px_-20px_rgb(0_0_0/0.5)]">
            <Wongoji />
          </div>
        </div>
      </section>

      <section className="border-b border-border bg-background">
        <div className={`${wrap} flex flex-wrap items-center gap-x-6 gap-y-2 py-5 text-sm`}>
          <span className="font-semibold text-muted-foreground">2026학년도 기재요령 한도</span>
          {ITEMS.map(([k, v]) => (
            <span key={k} className="whitespace-nowrap">
              <b>{k}</b> <span className="text-muted-foreground">{v}</span>
            </span>
          ))}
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
