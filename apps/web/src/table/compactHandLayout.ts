import type { HandDisplay } from './handDisplays'

export type CompactHandDisplay = Exclude<HandDisplay, 'classic'>

const sizes = {
  sidecar: { width: 66, min: 54, step: 84, gutter: 144 },
  island: { width: 60, min: 52, step: 83, gutter: 177 },
  index: { width: 79, min: 60, step: 88, gutter: 132 },
  fan: { width: 72, min: 56, step: 79, gutter: 156 },
}

export function computeCompactHandLayout(
  display: CompactHandDisplay,
  count: number,
  railWidth: number,
  railHeight: number,
) {
  const spec = sizes[display]
  const isPhone = railWidth < 700
  const index = display === 'index'
  const fan = display === 'fan'
  const tray = display === 'island'
  const gutter = Math.max(126, Math.min(spec.gutter, Math.round((railWidth * spec.gutter) / 1440)))
  const gutterLeft = isPhone ? (index ? 58 : 8) : gutter
  const gutterRight = isPhone ? (index ? 8 : 58) : gutter
  const stageWidth = Math.max(160, railWidth - gutterLeft - gutterRight)
  const inset = tray ? 12 : fan ? 10 : 8
  const available = stageWidth - 2 * inset

  // Keep the rank and suit together on Index cards. Portrait cards can overlap
  // down to a readable corner before the stage starts scrolling.
  const gap = fan ? 2 : 4
  const minStep = index ? spec.min + gap : 32
  const fit = Math.floor((available + gap) / Math.max(1, count)) - gap
  const height = railHeight - (tray ? 9 : 0)
  const maxWidth =
    index || (fan && height >= 132)
      ? spec.width
      : Math.min(spec.width, Math.floor((height - 27) / 1.4))
  const cardWidth = Math.min(maxWidth, Math.max(spec.min, fit))
  const step =
    count < 2
      ? cardWidth
      : Math.max(minStep, Math.min(spec.step, (available - cardWidth) / (count - 1)))
  const span = cardWidth + Math.max(0, count - 1) * step
  const scrollable = span > available + 0.5
  const startX = Math.max(inset, (stageWidth - span) / 2)
  const contentWidth = span + 2 * startX

  // Overflow clips vertical lifts too. Reserve room for the check badge,
  // selection lift and scrollbar before bending the fan.
  const maxHeight = height - (scrollable ? 36 : 27)
  const arch = fan ? Math.min(19, Math.max(0, height - (scrollable ? 102 : 92))) : 0
  const cardHeight = index
    ? Math.min(54, Math.max(36, maxHeight))
    : Math.min(Math.round(cardWidth * 1.4), scrollable ? maxHeight - arch : height - 12 - arch)

  const mid = (count - 1) / 2
  const tilt = Math.min(7.5, Math.max(6, mid) * 1.14)
  const cardPoses = Array.from({ length: count }, (_, i) => {
    const position = fan ? (i - mid) / Math.max(6, mid) : 0
    return {
      left: startX + i * step,
      bottom: 9 + arch * (1 - position ** 2),
      angleDeg: position * tilt,
    }
  })
  return {
    cardWidth,
    cardHeight,
    step,
    startX,
    gutterLeft,
    gutterRight,
    isPhone,
    scrollable,
    contentWidth,
    cardPoses,
  }
}
