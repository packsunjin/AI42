import Link from "next/link";
import { setDue } from "@/app/actions";
import type { Todo } from "@/lib/next";
import ActionForm from "./ActionForm";
import AskSky from "./AskSky";
import Dday from "./Dday";
import InviteLink from "./InviteLink";

/** 지금 할 것: 제일 급한 것 하나만 크게, 그다음 것은 한 줄씩. 별자리는 그 문서에서 채운 칸이다 */
export default function Now({ todos }: { todos: Todo[] }) {
  const [top, ...rest] = todos;
  if (!top) return null;
  return (
    <section className="card now" aria-label="지금 할 것">
      <AskSky n={top.part?.n ?? 0} of={top.part?.of ?? 5}>
        <small>
          지금 할 것 {top.due && <Dday due={top.due} />}
        </small>
        <h2>{top.head}</h2>
        <p>
          <strong>{top.from}</strong> {top.part && `칸 ${top.part.of}개 가운데 ${top.part.n}개를 채웠어요.`} {top.say}
        </p>
        <div className="row">
          {top.invite ? (
            <InviteLink code={top.invite} team={top.from} />
          ) : (
            <Link href={top.href} className="btn btn-primary">
              {top.go}
            </Link>
          )}
          {top.more.map(([label, href]) => (
            <Link key={href} href={href} className="btn">
              {label}
            </Link>
          ))}
        </div>
      </AskSky>
      {rest.length > 0 && (
        <ul className="list">
          {rest.slice(0, 3).map((t) => (
            <li key={t.id}>
              <span className="grow">
                {t.head}
                <small>{t.from}</small>
              </span>
              {t.due && <Dday due={t.due} />}
              <Link href={t.href} className="btn btn-sm">
                {t.go}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {top.docId && (
        <details>
          <summary>{top.due ? "내는 날 바꾸기" : "내는 날 정하기"}</summary>
          <ActionForm action={setDue.bind(null, top.docId)} submit="저장" inline fields={[{ name: "day", label: `"${top.from}" 내는 날`, type: "date", value: top.due ?? "" }]} />
        </details>
      )}
    </section>
  );
}
