"use client";

import { useEffect, useRef, useState } from "react";

/** 첫 장면 영상 (블렌더로 만든 원고지 도시). 먼저 사진을 보여 주고, 영상은 준비되면 그 위에 겹친다 */
export default function Film() {
  const ref = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState("");
  const [on, setOn] = useState(false);
  useEffect(() => {
    // 움직임을 줄이라고 했거나, 데이터를 아끼는 중이거나, 인터넷이 느리거나(3Mbps 밑, 영상이 0.9~2.7MB), 느린 기기면 사진만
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
