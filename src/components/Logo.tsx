export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Convivo" className="block shrink-0" style={{ borderRadius: size / 4 }}>
      <rect width="64" height="64" fill="#12262D" />
      <path d="M45.50 15.91A21 21 0 1 0 45.50 48.09" fill="none" stroke="#93D2E6" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M23.5 34.5 32 27l8.5 7.5V42a1.5 1.5 0 0 1-1.5 1.5H25a1.5 1.5 0 0 1-1.5-1.5z" fill="#E9B949" stroke="#E9B949" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  )
}
