export default function LanternMark({ size = 56 }) {
  return (
    <div className="lantern" aria-hidden="true">
      <svg width={size} height={Math.round(size * 1.4)} viewBox="0 0 50 70">
        <path d="M25 2 V10" stroke="#8A4B00" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        <path d="M15 10 H35 L32 16 H18 Z" fill="#8A4B00" />
        <rect x="14" y="16" width="22" height="38" rx="7" fill="rgba(255,200,90,0.45)" stroke="#8A4B00" strokeWidth="2.5" />
        <path d="M25 26 C29 32 29 38 25 42 C21 38 21 32 25 26 Z" fill="#F59E0B" />
        <path d="M17 54 H33 L35 60 H15 Z" fill="#8A4B00" />
      </svg>
    </div>
  );
}
