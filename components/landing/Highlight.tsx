"use client";

import { motion, useReducedMotion } from "motion/react";

/** 제목 한 줄에 형광펜을 긋는다. 첫 화면에서 한 번만 움직인다. */
export default function Highlight({ children }: { children: React.ReactNode }) {
  const still = useReducedMotion();
  const t = { duration: 0.7, delay: 0.35, ease: [0.65, 0, 0.35, 1] as const };
  return (
    <span className="relative inline-block">
      <motion.span
        aria-hidden
        className="absolute inset-x-[-0.1em] top-[0.12em] bottom-[0.02em] origin-left rounded-[4px] bg-hl"
        initial={{ scaleX: still ? 1 : 0 }}
        animate={{ scaleX: 1 }}
        transition={t}
      />
      <motion.span
        className="relative"
        initial={{ color: still ? "#101a14" : "#ffffff" }}
        animate={{ color: "#101a14" }}
        transition={{ ...t, duration: 0.35, delay: 0.6 }}
      >
        {children}
      </motion.span>
    </span>
  );
}
