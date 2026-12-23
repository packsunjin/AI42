import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
  // 글자리 AI 모델: 파일 이름에 판 번호가 있어서 한 번 받으면 다시 받지 않는다
  async headers() {
    return [{ source: "/ai/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
};

export default nextConfig;
