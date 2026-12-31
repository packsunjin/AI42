"use client";

import { useEffect, useState } from "react";
import Avatar from "./Avatar";
import { listen, streamUrl } from "@/lib/stream";

type U = { id: number; name: string; docId: number | null };

/** 지금 접속한 팀원 얼굴. docId 를 주면 그 문서를 보고 있는 사람만 보여준다. */
export default function Presence({ teamId, docId, meId }: { teamId: number; docId?: number; meId: number }) {
  const [users, setUsers] = useState<U[]>([]);
  useEffect(
    () =>
      listen(streamUrl(teamId, docId), (ev) => {
        if (ev.type === "presence") setUsers(ev.users);
      }),
    [teamId, docId],
  );
  const shown = docId ? users.filter((u) => u.docId === docId) : users;
  if (shown.length === 0) return null;
  return (
    <span className={shown.length === 1 && shown[0].id === meId ? "presence alone" : "presence"} title={shown.map((u) => u.name).join(", ") + (docId ? " 보는 중" : " 접속 중")}>
      <span className="avatars">
        {shown.slice(0, 5).map((u) => (
          <Avatar key={u.id} name={u.name} />
        ))}
      </span>
      <small>
        {shown.length === 1 && shown[0].id === meId ? "나만 있어요" : `${shown.length}명 ${docId ? "보는 중" : "접속 중"}`}
      </small>
    </span>
  );
}
