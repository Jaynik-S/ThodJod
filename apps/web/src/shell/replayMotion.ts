import type { Group } from '@thodjod/shared'
import { CARD_HEIGHT, CARD_STEP, CARD_WIDTH, groupHeight } from '../table/model'
import type { ReplayStep } from './cardSteps'
import { replayPath, type Box, type Point } from './replayPath'

export const TRAVEL = 850
const GATHER_RATIO = 0.24
const LIFT_SCALE = 1.04

function position(board: Group[], id: number) {
  const group = board.find((g) => g.cards.includes(id))
  if (!group) return
  return { x: group.x, y: group.y + group.cards.indexOf(id) * CARD_STEP, group }
}

function clamp(value: number, min: number, max: number) {
  if (max < min) return min
  return Math.max(min, Math.min(max, value))
}

function clampOriginToRect(rect: DOMRect, bounds: DOMRect): Point {
  return {
    x: clamp(rect.left, bounds.left, bounds.right - rect.width),
    y: clamp(rect.top, bounds.top, bounds.bottom - rect.height),
  }
}

// One elevated overlay carries every connected moving card above stationary
// cards for the entire transit. All animations share one seekable clock,
// including stationary neighbours shifting along either axis.
export function replayMotion(
  root: HTMLElement,
  view: HTMLElement,
  rail: HTMLElement | null,
  previous: Group[],
  step: ReplayStep,
  scale: number,
) {
  const { board, cards } = step
  const endGroup = board.find((g) => g.cards.includes(cards[0]))!
  const endIndices = cards.map((id) => endGroup.cards.indexOf(id))
  const minIndex = Math.min(...endIndices)
  const maxIndex = Math.max(...endIndices)
  const anchorId = endGroup.cards[minIndex]
  const start = position(previous, anchorId) ?? position(previous, cards[0])
  const end = position(board, anchorId)!
  const targets = cards.map((id) =>
    view.querySelector<HTMLElement>('[data-review-card="' + id + '"]')!,
  )
  const anchorTarget = view.querySelector<HTMLElement>('[data-review-card="' + anchorId + '"]')!
  const landing = anchorTarget.getBoundingClientRect()
  const viewport = view.getBoundingClientRect()
  const railRect = rail?.getBoundingClientRect() ?? null
  const slotOffsets = endIndices.map((idx) => Math.max(0, idx - minIndex) * CARD_STEP)
  const isContiguous = maxIndex - minIndex + 1 === cards.length
  const packetLogicalHeight = (maxIndex - minIndex) * CARD_STEP + CARD_HEIGHT
  const size = { width: CARD_WIDTH * scale, height: packetLogicalHeight * scale }
  const to: Point = { x: landing.left, y: landing.top }
  const screen = (p: Point): Point => ({
    x: to.x + (p.x - end.x) * scale,
    y: to.y + (p.y - end.y) * scale,
  })

  const rawOrigins = cards.map(
    (id) =>
      rail?.querySelector<HTMLElement>('[data-origin="' + id + '"]')?.getBoundingClientRect() ??
      null,
  )
  const clampedOrigins = rawOrigins.map((rect) =>
    rect && railRect
      ? clampOriginToRect(rect, railRect)
      : rect
        ? { x: rect.left, y: rect.top }
        : null,
  )
  const validOriginRects = rawOrigins.filter((r): r is DOMRect => r !== null)
  const hasHandOrigin = !start && validOriginRects.length > 0
  const originScale =
    hasHandOrigin && validOriginRects[0].width > 0 ? validOriginRects[0].width / CARD_WIDTH : scale

  let from: Point
  if (start) {
    const rawFrom = screen(start)
    // Keep offscreen board origins entering cleanly from the visible table edge
    // instead of flying over the header/hand/controls or getting clipped.
    from = {
      x: clamp(rawFrom.x, viewport.left, viewport.right - size.width),
      y: clamp(rawFrom.y, viewport.top, viewport.bottom - size.height),
    }
  } else if (hasHandOrigin) {
    if (cards.length === 1 && clampedOrigins[0]) {
      from = clampedOrigins[0]
    } else {
      const validPoints = clampedOrigins.filter((p): p is Point => p !== null)
      const avgX = validPoints.reduce((sum, p) => sum + p.x, 0) / validPoints.length
      const minY = Math.min(...validPoints.map((p) => p.y))
      from = {
        x: clamp(avgX, viewport.left, viewport.right - size.width),
        y: Math.min(minY, railRect!.bottom - size.height * LIFT_SCALE),
      }
    }
  } else {
    // Public entry (no private hand rail): start visibly at the bottom edge of the felt.
    const bottom = viewport.bottom - size.height
    // Give a bottom-row play room to glide sideways from the public edge.
    const offset = to.x < viewport.left + viewport.width / 2 ? 1 : -1
    from = {
      x: clamp(
        to.x + (Math.abs(bottom - to.y) < 48 ? offset * size.width * 1.5 : 0),
        viewport.left,
        viewport.right - size.width,
      ),
      y: Math.max(viewport.top, bottom),
    }
  }

  const pathBounds: Box = {
    x: viewport.left,
    y: viewport.top,
    width: viewport.width,
    height: (railRect ? railRect.bottom : viewport.bottom) - viewport.top,
  }
  // Prefer a clear path. In a boxed-in layout the raised packet can
  // pass over its neighbours without breaking the drag.
  const obstacles = board
    .filter((g) => g !== endGroup && !g.cards.some((id) => start?.group.cards.includes(id)))
    .map((g) => ({ ...screen(g), width: size.width, height: groupHeight(g.cards.length) * scale }))
  const path = replayPath(from, to, size, obstacles, pathBounds) ?? [from, to]
  const animations: Animation[] = []

  function animate(
    el: HTMLElement,
    frames: Keyframe[],
    easing = 'cubic-bezier(0.25, 0.08, 0.25, 1)',
    delay = 0,
    duration = TRAVEL - delay,
  ) {
    const a = el.animate(frames, { delay, duration, easing, fill: 'both' })
    a.pause()
    animations.push(a)
  }

  const layer = document.createElement('div')
  layer.dataset.replayLayer = ''
  Object.assign(layer.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '20',
    pointerEvents: 'none',
  })

  const packet = document.createElement('div')
  packet.dataset.replayPacket = ''
  if (!isContiguous) packet.dataset.noncontiguous = ''
  packet.setAttribute('aria-hidden', 'true')
  Object.assign(packet.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    width: CARD_WIDTH + 'px',
    height: packetLogicalHeight + 'px',
    transformOrigin: 'top left',
  })

  const gather = hasHandOrigin && cards.length > 1 ? TRAVEL * GATHER_RATIO : 0
  const startPacketScale = hasHandOrigin && cards.length === 1 ? originScale : scale
  const gatherScale = scale * LIFT_SCALE

  targets.forEach((el, i) => {
    const copy = el.cloneNode(true) as HTMLElement
    copy.removeAttribute('data-review-card')
    copy.removeAttribute('data-current')
    copy.removeAttribute('data-played')
    copy.style.top = slotOffsets[i] + 'px'
    copy.style.transformOrigin = 'top left'
    packet.appendChild(copy)
    el.style.visibility = 'hidden'

    const origin = clampedOrigins[i]
    const rawOrigin = rawOrigins[i]
    if (origin && rawOrigin && gather > 0) {
      const cardOriginScale = rawOrigin.width > 0 ? rawOrigin.width / CARD_WIDTH : originScale
      const relScale = cardOriginScale / gatherScale
      const dx = (origin.x - from.x) / gatherScale
      const dy = (origin.y - from.y) / gatherScale - slotOffsets[i]
      animate(
        copy,
        [{ transform: `translate(${dx}px,${dy}px) scale(${relScale})` }, { transform: 'none' }],
        'ease-in-out',
        0,
        gather,
      )
    }
  })

  layer.appendChild(packet)
  root.appendChild(layer)

  const frames = path.length <= 1 ? [from, to] : path
  const lastIdx = frames.length - 1
  const packetFrames: Keyframe[] = frames.map((p, idx) => {
    const t = lastIdx === 0 ? 1 : idx / lastIdx
    let s: number
    if (gather > 0) {
      // Already lifted at gatherScale after gathering; settle smoothly into final scale.
      s = gatherScale + (scale - gatherScale) * (t * t)
    } else if (hasHandOrigin && cards.length === 1) {
      // Smoothly scale from hand card size with a subtle mid-flight lift.
      const base = startPacketScale + (scale - startPacketScale) * t
      const lift = Math.sin(Math.PI * t) * (LIFT_SCALE - 1)
      s = base * (1 + lift)
    } else {
      const lift = Math.sin(Math.PI * t) * (LIFT_SCALE - 1)
      s = scale * (1 + lift)
    }
    return { transform: `translate(${p.x}px,${p.y}px) scale(${s})` }
  })

  animate(packet, packetFrames, 'cubic-bezier(0.32, 0.04, 0.2, 1)', gather)

  // Smoothly shift any stationary cards that moved along X and/or Y.
  for (const group of board) {
    for (const [index, id] of group.cards.entries()) {
      if (cards.includes(id)) continue
      const old = position(previous, id)
      if (!old) continue
      const dx = old.x - group.x
      const dy = old.y - (group.y + index * CARD_STEP)
      if (!dx && !dy) continue
      const el = view.querySelector<HTMLElement>('[data-review-card="' + id + '"]')
      if (!el) continue
      animate(el, [
        { transform: `translate(${dx}px,${dy}px)` },
        { transform: 'none', offset: 0.65 },
        { transform: 'none' },
      ])
    }
  }

  function seek(time: number) {
    const clamped = Math.max(0, Math.min(time, TRAVEL))
    const arrived = time >= TRAVEL
    packet.hidden = arrived
    for (const el of targets) el.style.visibility = arrived ? '' : 'hidden'
    for (const a of animations) a.currentTime = clamped
  }

  return {
    seek,
    dispose() {
      for (const a of animations) a.cancel()
      for (const el of targets) el.style.visibility = ''
      layer.remove()
    },
  }
}
