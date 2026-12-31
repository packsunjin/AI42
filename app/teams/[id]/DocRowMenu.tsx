"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { deleteDoc, renameDoc } from "@/app/actions";
import Menu from "@/components/Menu";
import Sheet from "@/components/Sheet";
import ConfirmSubmit from "@/components/ConfirmSubmit";

/** 보고서 줄의 ⋯: 이름 바꾸기, 지우기 (지우기는 만든 사람과 팀장만) */
export default function DocRowMenu({ id, title, canDelete }: { id: number; title: string; canDelete: boolean }) {
  const [rename, setRename] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const shut = () => wrap.current?.querySelector("details")?.removeAttribute("open");
  return (
    <span ref={wrap} className="doc-row-more">
      <Menu className="doc-row-menu" label={`${title} 메뉴`} icon={<MoreHorizontal size={18} aria-hidden />}>
        <button type="button" className="menu-link" onClick={() => (shut(), setRename(true))}>
          이름 바꾸기
        </button>
        <Link href={`/me/summary/${id}`} className="menu-link">
          활동 요약
        </Link>
        <Link href={`/docs/${id}/roles`} className="menu-link">
          역할 나누기
        </Link>
        {canDelete && (
          <form action={deleteDoc.bind(null, id)}>
            <ConfirmSubmit label="지우기" className="menu-link is-danger" question={`"${title}"을(를) 지울까요?`} />
          </form>
        )}
      </Menu>
      {rename && <Rename id={id} title={title} onClose={() => setRename(false)} />}
    </span>
  );
}

function Rename({ id, title, onClose }: { id: number; title: string; onClose: () => void }) {
  const router = useRouter();
  const [state, act, pending] = useActionState(renameDoc.bind(null, id), undefined);
  useEffect(() => {
    if (state?.message) {
      onClose();
      router.refresh();
    }
  }, [state, onClose, router]);
  return (
    <Sheet title="이름 바꾸기" onClose={onClose}>
      <form action={act} className="form rename-form">
        <p>
          <label>
            제목
            <input name="title" defaultValue={state?.values?.title ?? title} required maxLength={100} autoFocus />
          </label>
        </p>
        {state?.error && <p role="alert">{state.error}</p>}
        <p className="row">
          <button type="submit" className="btn-primary" disabled={pending}>바꾸기</button>
          <button type="button" onClick={onClose}>취소</button>
        </p>
      </form>
    </Sheet>
  );
}
