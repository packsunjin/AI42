import Link from "next/link";

export default function NotFound() {
  return (
    <main className="ui-page is-narrow acc-state">
      <h1>찾는 화면이 없어요</h1>
      <Link href="/teams" className="btn btn-primary">
        내 모둠으로
      </Link>
    </main>
  );
}
