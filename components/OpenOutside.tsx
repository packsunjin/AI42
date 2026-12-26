"use client";

import { useEffect, useState } from "react";

/** 카카오톡 안에서 열었을 때: 파일 받기와 마이크가 막히고 로그인도 따로라서, 원래 쓰는 브라우저로 옮긴다 */
export default function OpenOutside() {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (/KAKAOTALK/i.test(navigator.userAgent)) setUrl(`kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`);
  }, []);
  if (!url) return null;
  return (
    <p className="banner">
      <span>카카오톡 안에서는 파일 받기와 마이크가 안 돼요.</span>
      <a href={url} className="btn btn-sm">
        브라우저로 열기
      </a>
    </p>
  );
}
