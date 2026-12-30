"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Volume2, VolumeX } from "lucide-react";

const SRC = "/intro/promo.mp4";

/** 첫 화면 홍보 영상 (세로 39초, 자막은 영상 안에). 소리 없이 저절로 돌고, 누르면 처음부터 소리와 같이 본다 */
export default function Promo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [loud, setLoud] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    // 데이터를 아끼는 중이거나, 인터넷이 느리거나(3Mbps 밑, 영상이 3.2MB), 움직임을 줄이라고 했으면 사진만 두고 누를 때 받는다
    const net = (navigator as Navigator & { connection?: { saveData?: boolean; downlink?: number } }).connection;
    if (net?.saveData || (net?.downlink ?? 10) < 3 || document.documentElement.classList.contains("calm") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    v.muted = true;
    v.src = SRC;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { rootMargin: "200px 0px" }); // 안 보이면 쉰다
    io.observe(v);
    return () => io.disconnect();
  }, []);

  function press() {
    const v = ref.current;
    if (!v) return;
    if (loud) {
      v.muted = true;
      setLoud(false);
      return;
    }
    if (!v.getAttribute("src")) v.src = SRC;
    v.muted = false;
    v.currentTime = 0;
    setLoud(true);
    v.play().catch(() => {
      v.muted = true;
      setLoud(false);
    });
  }

  return (
    <div className="promo">
      <video
        ref={ref}
        poster="/intro/promo.jpg"
        muted
        loop
        playsInline
        preload="none"
        aria-label="글자리 소개 영상, 39초"
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button type="button" data-slot="promo" className="promo-hit" onClick={press} aria-label={loud ? "소리 끄기" : "소리 켜기, 처음부터 보기"}>
        {!playing && (
          <span className="promo-play">
            <Play aria-hidden />
          </span>
        )}
        <span className="promo-sound">
          {loud ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
          {loud ? "소리 끄기" : "소리 켜기"}
        </span>
      </button>
    </div>
  );
}
