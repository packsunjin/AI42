// textarea 와 Y.Text 를 맞추는 데 쓰는 순수 함수들 (브라우저용)

/**
 * 바뀌기 전/후 글에서 바뀐 구간 하나를 찾는다: [시작 위치, 지울 글자 수, 넣을 글]
 * caret: 고친 뒤 커서 자리. 같은 글자가 이어져서 어디를 고쳤는지 여러 답이 나오면 커서 바로 앞을 고친 것으로 본다
 * (칸 끝에서 친 글자가 다음 칸 소제목 쪽에 붙지 않게)
 */
export function diff(before: string, after: string, caret?: number): [number, number, string] {
  const cap = caret === undefined ? Infinity : Math.max(0, caret - Math.max(0, after.length - before.length));
  let start = 0;
  while (start < cap && start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = 0;
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++;
  return [start, before.length - start - end, after.slice(start, after.length - end)];
}

type Delta = { insert?: unknown; delete?: number; retain?: number }[];

/** 다른 사람의 편집(delta)이 들어왔을 때 내 커서 위치를 옮긴다. */
export function shiftPos(pos: number, delta: Delta): number {
  let i = 0;
  for (const d of delta) {
    if (i > pos) break;
    if (d.retain) i += d.retain;
    else if (typeof d.insert === "string") {
      pos += d.insert.length;
      i += d.insert.length;
    } else if (d.delete) pos -= Math.min(d.delete, pos - i);
  }
  return pos;
}
