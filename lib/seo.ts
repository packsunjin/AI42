import type { Metadata } from "next";

/** 검색과 공유: 실제 사이트 주소 (SITE_URL, 없으면 Render 가 넣어 주는 주소) */
export const SITE = (process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL || "https://ai42-workspace.onrender.com").replace(/\/$/, "");

/** 단톡방·SNS 에 링크를 붙이면 뜨는 그림 (public/og.jpg, 1200×630) */
export const OG_IMAGE = { url: "/og.jpg", width: 1200, height: 630, alt: "글자리: 네 명의 글이 별자리가 된다" };

/** 로그인 없이 보는 화면. sitemap.xml 에 들어간다 */
export const PUBLIC_PAGES = ["/", "/help", "/signup", "/login", "/privacy", "/terms", "/refund"];

/** 로그인 없이 보는 화면의 메타데이터: 제목, 설명, 대표 주소, 공유 카드. 검색에 나온다 */
export function publicMeta(path: string, title: string, description: string): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true },
    openGraph: { siteName: "글자리", locale: "ko_KR", type: "website", url: path, title, description, images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
  };
}
