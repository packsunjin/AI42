/** 이 브라우저에 남겨 두는 곳. 같이 쓰는 컴퓨터로 로그인했으면 창을 닫을 때 사라지는 곳에 둔다 (lib/auth.ts 의 shared) */
export const box = (): Storage => (/(?:^|; )shared=1/.test(document.cookie) ? sessionStorage : localStorage);
