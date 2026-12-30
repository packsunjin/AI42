import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listBooks, myDocs } from "@/lib/reading";
import ReadingList from "@/components/ReadingList";
import "./reading.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "독서 기록 | 글자리" };

/** 탐구로 읽은 책: 핵심 문장, 생긴 질문, 이어 쓴 보고서. 후속 탐구 질문과 생기부 문장을 짓는다 */
export default async function ReadingPage({ searchParams }: { searchParams: Promise<{ doc?: string }> }) {
  const user = await requireUser("/reading");
  const docs = myDocs(user.id);
  const want = Number((await searchParams).doc) || 0;
  return (
    <main className="ui-page is-narrow rec reading">
      <div className="ui-head">
        <Link href="/story" className="ui-back" aria-label="내 탐구 흐름">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>독서 기록</h1>
      </div>
      <ReadingList books={listBooks(user.id)} docs={docs} career={user.career} doc={docs.some((d) => d.id === want) ? want : 0} />
    </main>
  );
}
