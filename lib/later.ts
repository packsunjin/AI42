/** 쓸 때만 받는 큰 코드(파일 만들기, AI). 사이트가 업데이트되면 열어 둔 옛 화면에서는 받을 수 없다 */
export const later = <T>(code: Promise<T>): Promise<T> =>
  code.catch(() => {
    throw new Error("필요한 파일을 받지 못했어요. 인터넷을 확인하고 화면을 새로고침한 뒤 다시 눌러 주세요.");
  });
