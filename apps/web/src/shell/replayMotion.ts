import type { Group } from '@thodjod/shared'
import { CARD_STEP, CARD_WIDTH, groupHeight } from '../table/model'
import type { ReplayStep } from './cardSteps'
import { replayPath, type Point } from './replayPath'

export const TRAVEL = 850

function position(board: Group[], id: number) {
  const group = board.find((g) => g.cards.includes(id))
  if (!group) return
  return { x: group.x, y: group.y + group.cards.indexOf(id) * CARD_STEP, group }
}

// One overlay carries every connected card. All animations use the same
// seekable clock, including the neighbours making room for an insertion.
export function replayMotion(
  root: HTMLElement,
  view: HTMLElement,
  rail: HTMLElement | null,
  previous: Group[],
  step: ReplayStep,
  scale: number,
) {
  const { board, cards } = step
  const start = position(previous, cards[0])
  const end = position(board, cards[0])!
  const landing = view.querySelector<HTMLElement>('[data-current]')!.getBoundingClientRect()
  const viewport = view.getBoundingClientRect()
  const size = { width: CARD_WIDTH * scale, height: groupHeight(cards.length) * scale }
  const to = { x: landing.left, y: landing.top }
  const screen = (p: Point) => ({
    x: to.x + (p.x - end.x) * scale,
    y: to.y + (p.y - end.y) * scale,
  })
  const origins = cards.map((id) =>
    rail?.querySelector<HTMLElement>('[data-origin="' + id + '"]')?.getBoundingClientRect(),
  )
  const hand = origins[Math.floor(cards.length / 2)]
  const from = start
    ? screen(start)
    : hand
      ? {
          x: Math.max(viewport.left, Math.min(hand.left, viewport.right - size.width)),
          y: Math.max(viewport.bottom, hand.bottom - size.height),
        }
      : { x: to.x, y: viewport.bottom }
  const obstacles = board
    .filter((g) => g !== end.group && !g.cards.some((id) => start?.group.cards.includes(id)))
    .map((g) => ({ ...screen(g), width: size.width, height: groupHeight(g.cards.length) * scale }))
  const bounds = {
    x: viewport.left,
    y: viewport.top,
    width: viewport.width,
    height: viewport.height + (step.played ? size.height + 140 : 0),
  }
  // On a prepend, approach from the side rather than flying up through
  // the receiving run. Only its exposed top strip will remain visible.
  const covered = end.group.cards.indexOf(cards[0]) + cards.length < end.group.cards.length
  const below = screen(end.group).y + groupHeight(end.group.cards.length) * scale
  const tail = {
    x: to.x,
    y: to.y + size.height,
    width: size.width,
    height: below - to.y - size.height,
  }
  const path =
    (covered && from.y > to.y && replayPath(from, to, size, [...obstacles, tail], bounds)) ||
    replayPath(from, to, size, obstacles, bounds)
  const animations: Animation[] = []
  function animate(el: HTMLElement, frames: Keyframe[], easing = 'ease-in-out', delay = 0) {
    const a = el.animate(frames, { delay, duration: TRAVEL - delay, easing, fill: 'both' })
    a.pause()
    animations.push(a)
  }
  const packet = document.createElement('div')
  // Public entries start just outside the felt. Clip their approach to
  // the table, while letting review cards lift from the private hand rail.
  const layer = document.createElement('div')
  const bottom = rail?.getBoundingClientRect().bottom ?? viewport.bottom
  Object.assign(layer.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '20',
    pointerEvents: 'none',
    clipPath: 'inset(' + viewport.top + 'px 0 ' + (window.innerHeight - bottom) + 'px 0)',
  })
  packet.dataset.replayPacket = ''
  packet.setAttribute('aria-hidden', 'true')
  Object.assign(packet.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    width: CARD_WIDTH + 'px',
    height: groupHeight(cards.length) + 'px',
    transformOrigin: 'top left',
  })
  const targets = cards.map((id) =>
    view.querySelector<HTMLElement>('[data-review-card="' + id + '"]')!,
  )
  const gather = hand && cards.length > 1 && path ? TRAVEL * 0.24 : 0
  targets.forEach((el, i) => {
    const copy = el.cloneNode(true) as HTMLElement
    copy.removeAttribute('data-review-card')
    copy.removeAttribute('data-current')
    copy.removeAttribute('data-played')
    copy.style.top = i * CARD_STEP + 'px'
    packet.appendChild(copy)
    el.style.visibility = 'hidden'
    const origin = origins[i]
    if (origin && gather) {
      const x = (origin.left - from.x) / scale,
        y = (origin.top - from.y) / scale - i * CARD_STEP
      animate(
        copy,
        [
          { transform: 'translate(' + x + 'px,' + y + 'px)' },
          { transform: 'none', offset: 0.24 },
          { transform: 'none' },
        ],
        'linear',
      )
    }
  })
  layer.appendChild(packet)
  root.appendChild(layer)
  const transform = (p: Point) => 'translate(' + p.x + 'px,' + p.y + 'px) scale(' + scale + ')'
  // When the destination is enclosed or off screen, dissolve between the
  // two known positions instead of sweeping through neighbouring cards.
  if (path) {
    const frames = path.length === 1 ? [path[0], path[0]] : path
    animate(
      packet,
      frames.map((p) => ({ transform: transform(p) })),
      'cubic-bezier(.37,.02,.23,1)',
      gather,
    )
  } else {
    animate(packet, [
      { transform: transform(from), opacity: 1 },
      { transform: transform(from), opacity: 0, offset: 0.4 },
      { transform: transform(to), opacity: 0, offset: 0.5 },
      { transform: transform(to), opacity: 1 },
    ])
  }
  if (covered) {
    const clip = 'inset(0 0 ' + (groupHeight(cards.length) - cards.length * CARD_STEP) + 'px 0)'
    animate(packet, [
      { clipPath: 'inset(0)' },
      { clipPath: 'inset(0)', offset: 0.42 },
      { clipPath: clip, offset: 0.7 },
      { clipPath: clip },
    ])
  }
  for (const group of board) {
    for (const [index, id] of group.cards.entries()) {
      if (cards.includes(id)) continue
      const old = position(previous, id)
      const dy = old && old.y - group.y - index * CARD_STEP
      if (!dy) continue
      const el = view.querySelector<HTMLElement>('[data-review-card="' + id + '"]')!
      animate(el, [
        { transform: 'translateY(' + dy + 'px)' },
        { transform: 'none', offset: 0.6 },
        { transform: 'none' },
      ])
    }
  }
  function seek(time: number) {
    const arrived = time >= TRAVEL
    packet.hidden = arrived
    for (const el of targets) el.style.visibility = arrived ? '' : 'hidden'
    for (const a of animations) a.currentTime = Math.min(time, TRAVEL)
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
