"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** seconds마다 서버 화면을 새로 받는다 (0이면 안 함) */
export default function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!seconds) return;
    const t = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [seconds, router]);
  return null;
}
