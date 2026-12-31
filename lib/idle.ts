/** 화면이 다 뜨고 한가해지면 한 번 부른다 (느린 폰에서 처음 여는 데 끼어들지 않게). 끄는 함수를 돌려준다 */
export function whenIdle(f: () => void, wait = 3000) {
  const idle = "requestIdleCallback" in window; // 사파리에는 없다
  let id = 0;
  const t = setTimeout(() => (id = idle ? requestIdleCallback(f, { timeout: 5000 }) : window.setTimeout(f, 0)), wait);
  return () => {
    clearTimeout(t);
    if (idle) cancelIdleCallback(id);
  };
}
