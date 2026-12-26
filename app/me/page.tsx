import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listTeams } from "@/lib/teams";
import ActionForm from "@/components/ActionForm";
import MyNumber from "@/components/MyNumber";
import { changePassword, logout } from "../actions";
import { removeMe, rename } from "../people";

export const dynamic = "force-dynamic";
export const metadata = { title: "내 계정 — 글자리" };

export default async function MePage() {
  const user = await requireUser("/me");
  const alone = listTeams(user.id).filter((t) => t.member_count === 1).map((t) => t.name);
  return (
    <main className="narrow">
      <div className="page-head">
        <div>
          <h1>내 계정</h1>
          <p>{user.email}</p>
        </div>
      </div>
      <div className="stack">
        <section className="card">
          <h2>내 활동 모음</h2>
          <p className="muted">모둠마다 내가 한 일을 모아 봐요. 생기부 자기평가나 면접 준비에 옮겨 쓰기 좋아요.</p>
          <Link href="/me/record" className="btn btn-sm">
            내 활동 모음 보기
          </Link>
        </section>

        <section className="card" id="number">
          <h2>다른 컴퓨터에서 로그인</h2>
          <p className="muted">학교 컴퓨터에서 비밀번호를 치지 않아도 돼요. 그 컴퓨터의 로그인 화면에서 &quot;휴대폰 숫자로 로그인&quot;을 누르고 여기 뜨는 숫자를 넣으세요.</p>
          <MyNumber />
        </section>

        <section className="card">
          <h2>이름</h2>
          <ActionForm
            action={rename}
            submit="바꾸기"
            inline
            fields={[{ name: "name", label: "모둠원과 선생님께 보이는 이름", required: true, auto: "name", value: user.name }]}
          />
        </section>

        <section className="card">
          <h2>비밀번호</h2>
          <ActionForm
            action={changePassword}
            submit="비밀번호 바꾸기"
            fields={[
              { name: "password", label: "지금 비밀번호", type: "password", required: true, auto: "current-password" },
              { name: "next", label: "새 비밀번호 (8자 이상)", type: "password", required: true, auto: "new-password" },
            ]}
          />
        </section>

        <form action={logout}>
          <button type="submit" className="btn-quiet">
            로그아웃
          </button>
        </form>

        <details className="card">
          <summary>탈퇴하기</summary>
          <p className="muted">
            이름, 이메일, 비밀번호, 질문 연습에서 한 답이 바로 지워지고 되돌릴 수 없어요. 모둠에 쓴 글은 &quot;탈퇴한 사람&quot;이 쓴 것으로 남아요.
            {alone.length > 0 && ` 나 혼자인 모둠(${alone.join(", ")})은 문서와 파일까지 지워져요.`}
          </p>
          <ActionForm action={removeMe} submit="탈퇴하기" fields={[{ name: "password", label: "비밀번호를 넣어 확인", type: "password", required: true, auto: "current-password" }]} />
        </details>
      </div>
    </main>
  );
}
