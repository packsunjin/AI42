/** 서버가 첫 요청을 받기 전에 한 번 불린다.
 *  middleware.ts 가 있으면 이 파일이 edge 로도 묶인다. `if (NEXT_RUNTIME === "nodejs")` 안에 import 를 둬야 edge 묶음에서 lib/cloud(node:fs 등)가 빠진다 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startCloud } = await import("./lib/cloud");
    try {
      await startCloud(process.env.DATA_DIR || `${process.cwd()}/data`);
    } catch (e) {
      console.error("[저장] 파이어베이스에서 불러오지 못해 서버를 켜지 않아요:", (e as Error).message);
      process.exit(1);
    }
  }
}
