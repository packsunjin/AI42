import type { MetadataRoute } from "next";
import { SITE } from "@/lib/seo";

/** 검색 로봇: 모둠, 문서, 수업, API, 둘러보기는 긁지 않는다 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/docs", "/teams", "/classes", "/api", "/demo", "/me", "/settings", "/notifications", "/share", "/p/"] },
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
