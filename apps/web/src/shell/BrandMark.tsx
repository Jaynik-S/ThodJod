export function FaultLineMark({
  size = 24,
  variant = 'light',
}: {
  size?: number
  variant?: 'light' | 'dark'
}) {
  const upperFill = variant === 'dark' ? 'var(--cream, #f9edda)' : 'var(--accent, #ad4126)'
  const lowerFill = variant === 'dark' ? 'var(--brand-gold, #eba65d)' : 'var(--ink, #40231b)'

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <path d="M50 2 Q61 15 83 34 L62 34 41 49 41 34 17 34 Q39 15 50 2Z" fill={upperFill} />
      <path
        d="M10 43H32V66L65 43H90C110 70 76 92 56 73Q57 87 68 97H32Q43 87 44 73C24 92 -10 70 10 43Z"
        fill={lowerFill}
      />
    </svg>
  )
}

export function MiniCardsIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <rect x="9.5" y="4" width="11" height="15.5" rx="2" transform="rotate(9 15 12)" />
      <path d="M7.2 18.2l-2.1.4a1.6 1.6 0 0 1-1.9-1.3L1.5 6.8a1.6 1.6 0 0 1 1.3-1.8l5.3-.9" />
    </svg>
  )
}
