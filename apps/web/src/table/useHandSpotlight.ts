import { useLayoutEffect, useState, type RefObject } from 'react'

export type SpotlightPhase = 'off' | 'spotlight' | 'settled'
export const HAND_SPOTLIGHT_MS = 5000

export function remainingSpotlightMs(startedAt: number, now: number) {
  return Math.max(0, Math.min(HAND_SPOTLIGHT_MS, startedAt + HAND_SPOTLIGHT_MS - now))
}

export function computeWaveDelayMs(index: number, total: number) {
  // Even a very large hand should finish its wave within one second.
  return Math.round(index * Math.min(45, 580 / Math.max(1, total - 1)))
}

export function useHandSpotlight(
  turn: number | null,
  startedAt: number | undefined,
  clockOffset: number,
  connected: boolean,
  hand: RefObject<HTMLElement | null>,
): SpotlightPhase {
  const [bold, setBold] = useState(false)

  useLayoutEffect(() => {
    if (turn === null || !connected) {
      setBold(false)
      return
    }
    // Take a single clock sample for this turn. Board edits and timer
    // configuration also broadcast clock offsets, but must not replay the cue.
    const start = startedAt === undefined ? Date.now() : startedAt - clockOffset
    let timer: number | undefined
    let animations: Animation[] = []
    function cancel() {
      window.clearTimeout(timer)
      animations.forEach((animation) => animation.cancel())
      animations = []
      document.removeEventListener('visibilitychange', sync)
    }
    function sync() {
      cancel()
      const remaining = remainingSpotlightMs(start, Date.now())
      setBold(!document.hidden && remaining > 0)
      if (!remaining) return
      document.addEventListener('visibilitychange', sync)
      if (!document.hidden) timer = window.setTimeout(sync, remaining)
    }
    sync()

    if (
      !document.hidden &&
      remainingSpotlightMs(start, Date.now()) > HAND_SPOTLIGHT_MS - 300 &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      // Animate translate independently of selection and drag transforms.
      const cards = hand.current?.querySelectorAll('button[data-card]')
      cards?.forEach((card, i) => {
        if (!card.animate) return
        animations.push(
          card.animate([{ translate: '0 0' }, { translate: '0 -8px' }, { translate: '0 0' }], {
            duration: 420,
            delay: computeWaveDelayMs(i, cards.length),
            easing: 'ease-in-out',
          }),
        )
      })
    }
    return cancel
  }, [turn, startedAt, connected, hand])

  return turn === null ? 'off' : connected && bold ? 'spotlight' : 'settled'
}
