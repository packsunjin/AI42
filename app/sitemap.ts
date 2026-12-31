import type { MetadataRoute } from "next";
import { PUBLIC_PAGES, SITE } from "@/lib/seo";

/** 로그인 없이 보는 화면만 */
export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((p) => ({ url: SITE + (p === "/" ? "" : p), changeFrequency: "monthly", priority: p === "/" ? 1 : 0.5 }));
}
