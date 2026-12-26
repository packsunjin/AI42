"use client";

import dynamic from "next/dynamic";
import type { ComponentType, ReactNode } from "react";
import Sheet from "./Sheet";

/** 받지 못한 창 대신 여는 창 */
const Missed = ({ onClose }: { onClose?: () => void }) => (
  <Sheet title="창을 열지 못했어요" onClose={() => onClose?.()}>
    <p>이 창을 받지 못했어요. 인터넷을 확인하고 화면을 새로고침한 뒤 다시 열어 주세요.</p>
  </Sheet>
);

/** 받지 못하면 아무것도 안 보여 준다 (꾸밈, 덤) */
export const nothing = () => null;

/**
 * 처음 열 때는 안 쓰는 화면을, 쓸 때 받는다 (느린 폰에서 문서를 빨리 열려고).
 * 받지 못하면 (인터넷이 끊겼거나 사이트가 바뀜) 문서 화면이 통째로 오류 화면이 되지 않게 missed를 대신 보여 준다.
 * 미리 받아 두려면 그 화면에 <Prefetch files={laterFiles([...])} /> (components/Prefetch.tsx)
 */
export function lazyView<P extends object>(load: () => Promise<{ default: ComponentType<P> }>, missed: ComponentType<P> = Missed, loading?: () => ReactNode) {
  return dynamic<P>(() => load().then((m) => m.default, () => missed), { ssr: false, loading });
}
