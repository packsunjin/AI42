// 화면에서 사진 올리기 전에 (사진 넣기, 실험 일지)
/** 사진을 줄이고 다시 저장한다. 휴대폰 사진에 든 찍은 곳(위치) 정보도 이때 빠진다 */
export async function shrink(file: File): Promise<Blob> {
  const pic = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1600 / Math.max(pic.width, pic.height));
  const c = document.createElement("canvas");
  c.width = Math.round(pic.width * k);
  c.height = Math.round(pic.height * k);
  const ctx = c.getContext("2d")!;
  const png = file.type === "image/png" && file.size < 2_000_000;
  if (!png) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.drawImage(pic, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error())), png ? "image/png" : "image/jpeg", 0.86));
}
