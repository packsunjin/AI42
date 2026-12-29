import Link from "next/link";
import { setDue } from "@/app/actions";
import type { Todo } from "@/lib/next";
import ActionForm from "./ActionForm";
import Dday from "./Dday";
import InviteLink from "./InviteLink";

/** 이어서 하기: 제일 급한 것 하나. 나머지는 홈의 내 할 일에 줄로 */
export default function Now({ todo: top }: { todo?: Todo }) {
  if (!top) return null;
  return (
    <section className="ui-sheet now" aria-label="이어서 하기">
      <div className="ui-sheet-head">
        <h2>이어서 하기</h2>
        {top.docId && (
          <details className="now-due">
            <summary>{top.due ? "내는 날 바꾸기" : "내는 날 정하기"}</summary>
            <ActionForm action={setDue.bind(null, top.docId)} submit="저장" inline fields={[{ name: "day", label: "내는 날", type: "date", value: top.due ?? "" }]} />
          </details>
        )}
      </div>
      <div className="ui-row">
        <div className="ui-row-main">
          <span className="ui-row-title">{top.head}</span>
          <span className="ui-row-meta">
            {top.from}
            {top.part && `, ${top.part.n}/${top.part.of}칸`}
            {top.say && `, ${top.say}`}
            {top.more.map(([label, href]) => (
              <span key={href}>
                , <Link href={href}>{label}</Link>
              </span>
            ))}
          </span>
          {top.part && (
            <span className="ui-bar now-bar" aria-hidden>
              <i style={{ width: `${Math.round((top.part.n / top.part.of) * 100)}%` }} />
            </span>
          )}
        </div>
        <div className="ui-row-end">
          {top.due && <Dday due={top.due} />}
          {top.invite ? (
            <InviteLink code={top.invite} team={top.from} />
          ) : (
            <Link href={top.href} className="btn btn-primary">
              {top.go}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
