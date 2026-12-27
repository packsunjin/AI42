"use client";

import { useEffect, useRef, useState } from "react";

/** 첫 장면 영상 (Sculta 부품으로 만든 원고지 도시, sculta/ 에서 만든다). 먼저 사진을 보여 주고, 영상은 준비되면 그 위에 겹친다 */
export default function Film() {
  const ref = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState("");
  const [on, setOn] = useState(false);
  // 영상 칸을 지나면 위 막대를 흰색으로 (globals.css 의 html.past-hero)
  useEffect(() => {
    const hero = document.querySelector(".hero-sky");
    if (!hero) return;
    const io = new IntersectionObserver(([e]) => document.documentElement.classList.toggle("past-hero", !e.isIntersecting), { rootMargin: "-64px 0px 0px 0px" });
    io.observe(hero);
    return () => {
      io.disconnect();
      document.documentElement.classList.remove("past-hero");
    };
  }, []);
  useEffect(() => {
    // 움직임을 줄이라고 했거나, 데이터를 아끼는 중이거나, 인터넷이 느리거나(3Mbps 밑, 영상이 1~2.9MB), 느린 기기면 사진만
    const net = (navigator as Navigator & { connection?: { saveData?: boolean; downlink?: number } }).connection;
    if (net?.saveData || (net?.downlink ?? 10) < 3 || document.documentElement.classList.contains("calm") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setSrc(innerWidth < 760 ? "/intro/hero-s.mp4" : "/intro/hero.mp4");
  }, []);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause())); // 안 보이면 쉰다
    io.observe(v);
    return () => io.disconnect();
  }, [src]);
  return (
    <div className="film" aria-hidden>
      <picture>
        <source media="(max-width: 759px)" srcSet="/intro/hero-s.jpg" />
        <img src="/intro/hero.jpg" alt="" fetchPriority="high" />
      </picture>
      {src && <video ref={ref} src={src} muted loop playsInline preload="auto" onPlaying={() => setOn(true)} style={{ opacity: on ? 1 : 0 }} />}
    </div>
  );
}
