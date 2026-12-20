import type { MetadataRoute } from "next";

/** 휴대폰·컴퓨터에서 "홈 화면에 추가 / 앱 설치"가 되게 하는 설정 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AI42 — 팀 프로젝트 워크스페이스",
    short_name: "AI42",
    description: "생기부 팀 프로젝트를 위한 협업 공간",
    start_url: "/teams",
    display: "standalone",
    background_color: "#f6f7fb",
    theme_color: "#4f46e5",
    lang: "ko",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
