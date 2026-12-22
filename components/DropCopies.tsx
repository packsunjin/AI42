"use client";

import { useEffect } from "react";
import { dropCopies } from "@/lib/docCopy";

/** 로그아웃한 뒤: 같이 쓰는 컴퓨터에 글이 남지 않게 이 기기의 사본을 지운다 */
export default function DropCopies() {
  useEffect(dropCopies, []);
  return null;
}
