import type { MetadataRoute } from "next";

/** 휴대폰·컴퓨터에서 "홈 화면에 추가 / 앱 설치"가 되게 하는 설정 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "글자리 — 무임승차 없는 모둠 과제",
    short_name: "글자리",
    description: "같이 쓰는 문서와 글자 단위 기여 기록. 생기부 팀 프로젝트용.",
    start_url: "/teams",
    display: "standalone",
    background_color: "#070819",
    theme_color: "#070819",
    lang: "ko",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
