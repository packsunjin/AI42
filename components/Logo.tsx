/** 글자리 로고: 네 사람의 색을 가진 별 네 개를 이으면 '글'의 첫 글자 ㄱ */
export default function Logo({ size = 26, word = true }: { size?: number; word?: boolean }) {
  return (
    <span className="logo-in">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="logo-mark">
        <path d="M10 19L32 11L53 17L44 54" fill="none" stroke="currentColor" strokeWidth="4.6" strokeLinejoin="round" />
        <circle cx="10" cy="19" r="8" fill="#ff4d8d" />
        <circle cx="32" cy="11" r="7" fill="#ffb020" />
        <circle cx="53" cy="17" r="10" fill="#3d7bff" />
        <circle cx="44" cy="54" r="8.5" fill="#14c38e" />
      </svg>
      {word && <span className="logo-word">글자리</span>}
    </span>
  );
}
