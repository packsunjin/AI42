"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const PART: Record<string, string> = { "#bye": "account", "#number": "general" };

/** 주소의 # 은 서버가 못 보니 화면에서 옮긴다 */
export default function ToSettings() {
  const router = useRouter();
  useEffect(() => {
    const h = location.hash;
    router.replace(PART[h] ? `/settings?s=${PART[h]}${h}` : "/settings");
  }, [router]);
  return <Link href="/settings">설정</Link>;
}
