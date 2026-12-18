export function SpadeCrest({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <path
        d="M12 2.2C8.6 6.4 3.4 9.7 3.4 14.1C3.4 17.5 6.1 19.6 9 19.1C10.2 18.9 11.1 18.2 11.5 17.3C11.4 19.2 10.6 20.8 8.9 21.8H15.1C13.4 20.8 12.6 19.2 12.5 17.3C12.9 18.2 13.8 18.9 15 19.1C17.9 19.6 20.6 17.5 20.6 14.1C20.6 9.7 15.4 6.4 12 2.2Z"
        fill="var(--accent)"
      />
      <path d="M12 9.2L13.7 12L12 14.8L10.3 12L12 9.2Z" fill="var(--cream)" />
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
