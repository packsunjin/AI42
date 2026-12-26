"use client";

import { useEffect, useState } from "react";
import CopyButton from "./CopyButton";

/** 폰 달력에 넣는 단추들. 주소는 이 화면을 연 곳(글자리 주소)으로 만든다 */
export default function CalLink({ token }: { token: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${location.origin}/api/cal/${token}.ics`), [token]);
  if (!url) return null;
  const webcal = url.replace(/^https?:/, "webcal:");
  return (
    <div className="row cal-links">
      <a className="btn" href={webcal}>
        아이폰·맥 달력에 넣기
      </a>
      <a className="btn" href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noreferrer">
        구글 캘린더에 넣기
      </a>
      <CopyButton text={url} label="주소 복사" />
    </div>
  );
}
