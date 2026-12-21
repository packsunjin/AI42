/** 모둠 로고: 책상 네 개를 붙인 모둠 자리 (2×2) + 글자 */
export default function Logo({ size = 22, word = true }: { size?: number; word?: boolean }) {
  return (
    <span className="logo-in">
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="logo-mark">
        <rect x="1" y="1" width="10" height="10" rx="3.2" fill="#ff4d8d" />
        <rect x="13" y="1" width="10" height="10" rx="5" fill="#ffb020" />
        <rect x="1" y="13" width="10" height="10" rx="5" fill="#14c38e" />
        <rect x="13" y="13" width="10" height="10" rx="3.2" fill="#3d7bff" />
      </svg>
      {word && <span className="logo-word">모둠</span>}
    </span>
  );
}
