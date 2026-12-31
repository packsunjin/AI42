"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { listen, streamUrl } from "@/lib/stream";

/** 회의록 목록: 다른 모둠원이 회의록을 고치면 다시 받는다 */
export default function MeetingLive({ teamId, me }: { teamId: number; me: number }) {
  const router = useRouter();
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const off = listen(streamUrl(teamId), (ev) => {
      if (ev.type !== "meeting" || ev.by === me) return;
      clearTimeout(t);
      t = setTimeout(() => router.refresh(), 800);
    });
    return () => {
      clearTimeout(t);
      off();
    };
  }, [teamId, me, router]);
  return null;
}
