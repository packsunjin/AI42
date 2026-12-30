"use client";

import { useState } from "react";
import { toast } from "./Toast";

export default function CopyButton({ text, label = "복사" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          toast("복사했어요");
        } catch {
          toast("복사하지 못했어요", "error");
        }
      }}
    >
      {done ? "복사됨" : label}
    </button>
  );
}
