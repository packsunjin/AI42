"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** 5초마다 화면을 새로 받아 온다 (결제 확인 중일 때) */
export default function AutoReload() {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
