"use client";

import type { RefObject } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import type { View } from "./Cosmos";

/** 별자리 확대, 축소, 처음 크기 */
export default function ZoomButtons({ view }: { view: RefObject<View> }) {
  return (
    <div className="zoom-btns" role="group" aria-label="별자리 크기">
      <button type="button" onClick={() => view.current.zoomBy?.(1.45)} aria-label="확대" title="확대">
        <Plus size={18} />
      </button>
      <button type="button" onClick={() => view.current.zoomBy?.(1 / 1.45)} aria-label="축소" title="축소">
        <Minus size={18} />
      </button>
      <button type="button" onClick={() => view.current.home?.()} aria-label="처음 크기로" title="처음 크기로">
        <Maximize size={16} />
      </button>
    </div>
  );
}
