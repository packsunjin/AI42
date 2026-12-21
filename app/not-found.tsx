import Link from "next/link";

export default function NotFound() {
  return (
    <main className="narrow state-page">
      <p className="state-code">404</p>
      <h1>찾는 화면이 없어요</h1>
      <p>
        주소가 바뀌었거나, 지워졌거나, 내가 들어가 있지 않은 모둠의 화면일 수 있어요. 다른 모둠의 문서는 초대 코드로
        참여해야 볼 수 있어요.
      </p>
      <p className="row">
        <Link href="/teams" className="btn btn-primary">
          내 모둠으로 가기
        </Link>
        <Link href="/" className="btn">
          처음 화면
        </Link>
      </p>
    </main>
  );
}
