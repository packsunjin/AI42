"use client";

import { lazyView, nothing } from "../Later";

/** 소개 화면 아래쪽 별자리: 첫 화면을 그린 다음에 받는다 (별자리 그리기 코드가 크다) */
const SkyLazy = lazyView<{ text: string; goal: string }>(() => import("./SkyDemo"), nothing);
export default SkyLazy;
