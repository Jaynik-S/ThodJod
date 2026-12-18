import { rank, suit } from '@thodjod/shared'
import { rankLabel, suitInfo, type SuitKey } from './model'

const SUIT_PATHS: Record<SuitKey, string> = {
  H: 'M0 9.1C-2.8 5-9.5 1.3-9.5-4.1C-9.5-9.8-2.4-10.5 0-4.9C2.4-10.5 9.5-9.8 9.5-4.1C9.5 1.3 2.8 5 0 9.1Z',
  D: 'M0-10Q3.7-4.3 7.8 0Q3.7 4.3 0 10Q-3.7 4.3-7.8 0Q-3.7-4.3 0-10Z',
  S: 'M0-10C-3.1-6-9.4-2.2-9.4 2.2C-9.4 7.3-3 8.7-.8 3.5Q-.9 7.3-4.1 9.3H4.1Q.9 7.3.8 3.5C3 8.7 9.4 7.3 9.4 2.2C9.4-2.2 3.1-6 0-10Z',
  C: 'M-1.9-1.5C-6.9-4.7-4.5-10 0-10C4.5-10 6.9-4.7 1.9-1.5C6.9-4.4 11.4.6 8.6 4.7C6.5 8 2.6 6.9.8 3.5Q.8 7.6 4 9.3H-4Q-.8 7.6-.8 3.5C-2.6 6.9-6.5 8-8.6 4.7C-11.4.6-6.9-4.4-1.9-1.5Z',
}

export function SuitIcon({ suitKey, className }: { suitKey: SuitKey; className?: string }) {
  return (
    <svg viewBox="-10.5 -10.5 21 21" className={className} aria-hidden="true" focusable="false">
      <path d={SUIT_PATHS[suitKey]} fill="currentColor" />
    </svg>
  )
}

function Pip({
  suitKey,
  x,
  y,
  size,
  flip = false,
  fill = 'currentColor',
}: {
  suitKey: SuitKey
  x: number
  y: number
  size: number
  flip?: boolean
  fill?: string
}) {
  const s = size / 20
  const transform = flip
    ? `translate(${x} ${y}) rotate(180) scale(${s})`
    : `translate(${x} ${y}) scale(${s})`
  return <path d={SUIT_PATHS[suitKey]} fill={fill} transform={transform} />
}

/**
 * Original-art minimalist gold court emblems matching 04-Sandalwood:
 * - J (11): feathered cavalier cap
 * - Q (12): arched jeweled coronet crown
 * - K (13): sovereign flared crown
 */
function CourtEmblem({
  rankNum,
  cx,
  cy,
  scale,
}: {
  rankNum: number
  cx: number
  cy: number
  scale: number
}) {
  const gold = 'var(--gold, #b98740)'

  if (rankNum === 11) {
    // Jack: feathered cavalier cap with sweeping plume & clean base brim
    return (
      <g transform={`translate(${cx} ${cy}) scale(${scale})`} fill={gold}>
        {/* Plume sweeping up and right */}
        <path d="M-2 -5 C4 -14 14 -17 21 -14 C16 -10 13 -6 11 -1 C7 -3 3 -4 -2 -5 Z" />
        <path d="M6 -11 C12 -14 17 -14 21 -11 C17 -9 14 -7 12 -3 Z" opacity="0.72" />
        {/* Cap dome */}
        <path d="M-16 4 C-16 -7 -6 -11 4 -9 C11 -8 14 -3 14 4 Z" />
        {/* Subtle band separation + clean brim */}
        <rect x="-18" y="6.8" width="36" height="3.2" rx="1.6" />
      </g>
    )
  }

  if (rankNum === 12) {
    // Queen: graceful arched coronet with delicate pearl tips and slender double bar
    return (
      <g transform={`translate(${cx} ${cy}) scale(${scale})`} fill={gold}>
        <path d="M-16 5 L-19 -8 C-14 -4 -9 -3 -6 -4 L0 -15 L6 -4 C9 -3 14 -4 19 -8 L16 5 Z" />
        <circle cx="-19" cy="-10.5" r="2.2" />
        <circle cx="0" cy="-17.6" r="2.6" />
        <circle cx="19" cy="-10.5" r="2.2" />
        <path d="M0 -4 L2.4 -1 L0 2 L-2.4 -1 Z" fill="var(--paper, #fffaf1)" opacity="0.88" />
        <rect x="-15" y="7.5" width="30" height="2.8" rx="1.4" />
      </g>
    )
  }

  // King: stately wide sovereign crown with bold peaks, orbs, and base band
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale})`} fill={gold}>
      <path d="M-17 5 L-21 -10 L-10 -2 L0 -15 L10 -2 L21 -10 L17 5 Z" />
      <circle cx="-21" cy="-12.5" r="2.3" />
      <circle cx="0" cy="-17.8" r="2.8" />
      <circle cx="21" cy="-12.5" r="2.3" />
      <circle cx="-10" cy="-4.5" r="1.4" fill="var(--paper, #fffaf1)" opacity="0.7" />
      <circle cx="0" cy="-5.2" r="1.7" fill="var(--paper, #fffaf1)" opacity="0.78" />
      <circle cx="10" cy="-4.5" r="1.4" fill="var(--paper, #fffaf1)" opacity="0.7" />
      <rect x="-16.5" y="7.5" width="33" height="3.2" rx="1.6" />
    </g>
  )
}

type PipPos = readonly [x: number, y: number, flip: boolean]

function numberPips(
  n: number,
  leftX: number,
  midX: number,
  rightX: number,
  topY: number,
  botY: number,
): PipPos[] {
  const midY = (topY + botY) / 2
  const pos: PipPos[] = []
  const add = (x: number, y: number) => pos.push([x, y, y > midY + 0.5])
  const pair = (y: number) => {
    add(leftX, y)
    add(rightX, y)
  }

  if (n === 2) {
    add(midX, topY)
    add(midX, botY)
  } else if (n === 3) {
    add(midX, topY)
    add(midX, midY)
    add(midX, botY)
  } else if (n === 4) {
    pair(topY)
    pair(botY)
  } else if (n === 5) {
    pair(topY)
    pair(botY)
    add(midX, midY)
  } else if (n === 6) {
    pair(topY)
    pair(midY)
    pair(botY)
  } else if (n === 7) {
    pair(topY)
    pair(midY)
    pair(botY)
    add(midX, topY + (midY - topY) * 0.5)
  } else if (n === 8) {
    pair(topY)
    pair(midY)
    pair(botY)
    add(midX, topY + (midY - topY) * 0.5)
    add(midX, midY + (botY - midY) * 0.5)
  } else if (n === 9) {
    const r2 = topY + (botY - topY) * 0.33
    const r3 = topY + (botY - topY) * 0.67
    pair(topY)
    pair(r2)
    pair(r3)
    pair(botY)
    add(midX, midY)
  } else if (n === 10) {
    const r2 = topY + (botY - topY) * 0.33
    const r3 = topY + (botY - topY) * 0.67
    pair(topY)
    pair(r2)
    pair(r3)
    pair(botY)
    add(midX, topY + (r2 - topY) * 0.5)
    add(midX, r3 + (botY - r3) * 0.5)
  }
  return pos
}

/**
 * Compact bottom-card body art for vertical board stacks (fits the 70x67px body below the 27px strip).
 */
export function BoardCardBodyArt({ cardId }: { cardId: number }) {
  const r = rank(cardId)
  const s = suitInfo(suit(cardId)).key

  if (r === 1) {
    return (
      <svg viewBox="0 0 70 67" width="100%" height="100%" aria-hidden="true" focusable="false">
        <Pip suitKey={s} x={35} y={33} size={s === 'S' ? 24 : 22} />
      </svg>
    )
  }

  if (r >= 11) {
    return (
      <svg viewBox="0 0 70 67" width="100%" height="100%" aria-hidden="true" focusable="false">
        <CourtEmblem rankNum={r} cx={35} cy={26} scale={0.72} />
        <Pip suitKey={s} x={35} y={48} size={13} />
      </svg>
    )
  }

  const pips =
    r >= 9
      ? numberPips(r, 25, 35, 45, 12, 54)
      : r >= 6
        ? numberPips(r, 25, 35, 45, 14, 52)
        : numberPips(r, 24, 35, 46, 16, 50)
  const pipSize = r >= 9 ? 8.2 : r >= 6 ? 9.4 : 10.6

  return (
    <svg viewBox="0 0 70 67" width="100%" height="100%" aria-hidden="true" focusable="false">
      {pips.map(([x, y, flip], idx) => (
        <Pip key={idx} suitKey={s} x={x} y={y} size={pipSize} flip={flip} />
      ))}
    </svg>
  )
}

/**
 * Full-face playing card artwork for the bottom hand rail (viewBox 100x140).
 */
export function HandCardFaceArt({ cardId }: { cardId: number }) {
  const r = rank(cardId)
  const label = rankLabel(r)
  const s = suitInfo(suit(cardId)).key

  const corner = (
    <>
      <text
        x="14"
        y="23"
        textAnchor="middle"
        fontFamily="Georgia, Cambria, 'Times New Roman', serif"
        fontSize={r === 10 ? '20' : '23'}
        fontWeight="700"
        letterSpacing={r === 10 ? '-1.2' : '-0.4'}
        fill="currentColor"
      >
        {label}
      </text>
      <Pip suitKey={s} x={14} y={35} size={14.5} />
    </>
  )

  let center: React.ReactNode
  if (r === 1) {
    center = <Pip suitKey={s} x={50} y={70} size={s === 'S' ? 54 : 45} />
  } else if (r >= 11) {
    center = (
      <>
        <CourtEmblem rankNum={r} cx={50} cy={59} scale={1.43} />
        <Pip suitKey={s} x={50} y={93} size={26} />
      </>
    )
  } else {
    const pips =
      r >= 9
        ? numberPips(r, 36, 50, 64, 27, 113)
        : r >= 6
          ? numberPips(r, 36, 50, 64, 30, 110)
          : numberPips(r, 35, 50, 65, 32, 108)
    const pipSize = r >= 9 ? 14.2 : r >= 6 ? 16.4 : 18.2
    center = pips.map(([x, y, flip], idx) => (
      <Pip key={idx} suitKey={s} x={x} y={y} size={pipSize} flip={flip} />
    ))
  }

  return (
    <svg viewBox="0 0 100 140" width="100%" height="100%" aria-hidden="true" focusable="false">
      {corner}
      <g transform="translate(100 140) rotate(180)">{corner}</g>
      {center}
    </svg>
  )
}

/**
 * Miniature stacked draw-deck card icon matching top-left of 04-Sandalwood.
 */
export function DeckCardIcon({ empty }: { empty: boolean }) {
  return (
    <svg viewBox="0 0 34 46" width="30" height="41" aria-hidden="true" focusable="false">
      {!empty && (
        <rect
          x="4.5"
          y="4.5"
          width="26"
          height="38"
          rx="4"
          fill="#efe3cf"
          stroke="rgba(64, 44, 36, 0.22)"
          strokeWidth="1"
        />
      )}
      <rect
        x="2"
        y="2"
        width="26"
        height="38"
        rx="4"
        fill={empty ? 'rgba(245, 234, 217, 0.45)' : 'var(--paper, #fffaf1)'}
        stroke={empty ? 'rgba(64, 44, 36, 0.28)' : 'rgba(64, 44, 36, 0.25)'}
        strokeWidth="1"
        strokeDasharray={empty ? '3 2.5' : undefined}
      />
      {!empty && (
        <>
          <rect
            x="5.5"
            y="5.5"
            width="19"
            height="31"
            rx="2"
            fill="none"
            stroke="rgba(155, 65, 43, 0.38)"
            strokeWidth="0.9"
          />
          <Pip suitKey="S" x={15} y={21} size={11.5} fill="var(--accent, #9b412b)" />
        </>
      )}
    </svg>
  )
}
