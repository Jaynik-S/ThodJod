import type { RoomView } from '@thodjod/shared'

// A play advances exactly one turn. Reconnects, initial deals, and board edits
// must never turn existing cards into a play by the current seat.
type Snapshot = Pick<RoomView, 'code' | 'me' | 'version'> & {
  game: Pick<NonNullable<RoomView['game']>, 'active' | 'turn' | 'board'> | null
}

export function livePlay(previous: Snapshot | null, room: Snapshot) {
  if (!previous) return null
  const before = previous.game
  const after = room.game
  if (
    !before?.active ||
    !after ||
    previous.code !== room.code ||
    previous.me !== room.me ||
    previous.version + 1 !== room.version ||
    before.turn + 1 !== after.turn
  )
    return null

  const existing = new Set(before.board.flatMap((group) => group.cards))
  const cards = after.board.flatMap((group) => group.cards).filter((id) => !existing.has(id))
  if (cards.length !== 1 && cards.length !== 3) return null
  return { player: before.active, cards }
}

export function revealDelta(start: number, end: number, size: number) {
  if (start >= 0 && end <= size) return 0
  if (end - start >= size) {
    if (start <= 0 && end >= size) return 0
    return start > 0 ? start : end - size
  }
  return start < 0 ? Math.floor(start) : Math.ceil(end - size)
}

// Scroll only the table. Bound the duration even for a tall board and yield
// immediately to manual input rather than steering underneath a new drag.
export function revealPlay(scroller: HTMLElement, targets: DOMRect[], reduced: boolean) {
  const viewport = scroller.getBoundingClientRect()
  const dx = revealDelta(
    Math.min(...targets.map((r) => r.left)) - viewport.left,
    Math.max(...targets.map((r) => r.right)) - viewport.left,
    scroller.clientWidth,
  )
  const dy = revealDelta(
    Math.min(...targets.map((r) => r.top)) - viewport.top,
    Math.max(...targets.map((r) => r.bottom)) - viewport.top,
    scroller.clientHeight,
  )
  if (!dx && !dy) return
  if (reduced) {
    scroller.scrollBy({ left: dx, top: dy, behavior: 'instant' })
    return
  }

  const { scrollLeft, scrollTop } = scroller
  const start = performance.now()
  const controller = new AbortController()
  let frame = requestAnimationFrame(step)
  function stop() {
    cancelAnimationFrame(frame)
    controller.abort()
  }
  function step(now: number) {
    const t = Math.min(1, Math.max(0, (now - start) / 420))
    const progress = 1 - (1 - t) ** 3
    scroller.scrollTo(scrollLeft + dx * progress, scrollTop + dy * progress)
    if (t < 1) frame = requestAnimationFrame(step)
    else stop()
  }
  for (const event of ['pointerdown', 'wheel', 'keydown']) {
    window.addEventListener(event, stop, {
      capture: true,
      passive: true,
      signal: controller.signal,
    })
  }
  return stop
}
