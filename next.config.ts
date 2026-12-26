import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
  // 제목·설명(<title>, <meta>)을 처음부터 <head>에 넣는다 (Next.js는 사람이 열면 나중에 <body>로 흘려보낸다).
  // 흘려보내면 카카오톡처럼 <head>만 읽는 미리보기는 제목을 못 본다 (Next.js가 아는 봇 목록에 카카오톡이 없다).
  htmlLimitedBots: /.*/,
  // 글자리 AI 모델: 파일 이름에 판 번호가 있어서 한 번 받으면 다시 받지 않는다
  async headers() {
    return [{ source: "/ai/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
};

export default nextConfig;
