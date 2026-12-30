import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, Ellipsis } from "lucide-react";
import Logo from "./Logo";
import Menu from "./Menu";

/** 문서에서 나온 화면(완성본, 발표, 질문 연습, 기록)의 위 줄: 뒤로, 화면 이름, 이 화면의 할 일, 나머지는 ⋯ 안에.
    back 이 없는 화면(공유, 교실 컴퓨터)은 로그인 안 한 사람도 보니까 뒤로 대신 로고 */
export default function OutputBar({ back, backLabel = "뒤로", title, more, children }: {
  back?: string;
  backLabel?: string;
  title: ReactNode;
  more?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="ui-appbar out-bar">
      {back ? (
        <Link href={back} className="ui-back" aria-label={backLabel} data-tip={backLabel}>
          <ChevronLeft size={22} aria-hidden />
        </Link>
      ) : (
        <Link href="/" className="logo out-logo" aria-label="글자리 처음으로" data-tip="처음으로">
          <Logo size={24} />
        </Link>
      )}
      <h1 className="ui-appbar-title">{title}</h1>
      {children}
      {more && (
        <Menu className="out-more" label="더 보기" icon={<Ellipsis size={20} aria-hidden />}>
          {more}
        </Menu>
      )}
    </header>
  );
}
