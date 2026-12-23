import type { MetadataRoute } from "next";

/** 휴대폰·컴퓨터에서 "홈 화면에 추가 / 앱 설치"가 되게 하는 설정 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "글자리 — 무임승차 없는 모둠 과제",
    short_name: "글자리",
    description: "AI 초안을 우리 보고서로. 같이 쓰고, 한글 파일과 발표 자료로 받고, 누가 무엇을 했는지 남겨요.",
    start_url: "/teams",
    display: "standalone",
    background_color: "#070819",
    theme_color: "#070819",
    lang: "ko",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-mask.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
