"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** 예전 주소(/teams/1#tasks 같은 알림·달력 링크)를 새 탭으로 옮긴다 */
export default function HashGo({ teamId }: { teamId: number }) {
  const router = useRouter();
  useEffect(() => {
    const to = { "#tasks": "/tasks", "#files": "/files", "#members": "/manage#members" }[location.hash];
    if (to) router.replace(`/teams/${teamId}${to}`);
  }, [teamId, router]);
  return null;
}
