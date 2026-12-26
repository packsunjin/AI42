"use client";

import { useEffect, useState } from "react";
import * as Y from "yjs";
import { fromB64 } from "./b64";
import { listen, streamUrl } from "./stream";

/** 읽기만 하는 화면(완성본, 발표)에서 문서 글을 실시간으로 받는다. 아직 못 읽었으면 null (빈 글과 다르다) */
export function useDocText(docId: number, teamId: number, state: string): string | null {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const doc = new Y.Doc();
    const add = (update: string) => {
      Y.applyUpdate(doc, fromB64(update));
      setText(doc.getText("body").toString());
    };
    add(state);
    return listen(streamUrl(teamId, docId), async (e) => {
      if (e.type === "doc" && e.docId === docId) add(e.update);
      if (e.type !== "ready") return;
      // 끊긴 사이에 바뀐 것
      const res = await fetch(`/api/docs/${docId}`).catch(() => null);
      if (res?.ok) add((await res.json()).state);
    });
  }, [docId, teamId, state]);
  return text;
}
