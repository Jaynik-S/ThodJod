import { afterEach, describe, expect, it } from 'vitest'
import type { Group } from '@thodjod/shared'
import { CARD_STEP, CARD_WIDTH, CARD_HEIGHT } from '../table/model'
import { replayMotion, TRAVEL } from './replayMotion'
import type { ReplayStep } from './cardSteps'

type RecordedAnimation = {
  frames: Keyframe[]
  options: KeyframeAnimationOptions
  currentTime: number
  paused: boolean
  cancelled: boolean
  pause: () => void
  cancel: () => void
}

class FakeElement {
  tagName: string
  dataset: Record<string, string> = {}
  style: Record<string, string> = {}
  attributes = new Map<string, string>()
  children: FakeElement[] = []
  parent: FakeElement | null = null
  hidden = false
  rect: DOMRect
  animations: RecordedAnimation[] = []

  constructor(tagName = 'div', rect?: Partial<DOMRect>) {
    this.tagName = tagName
    const left = rect?.left ?? 0
    const top = rect?.top ?? 0
    const width = rect?.width ?? CARD_WIDTH
    const height = rect?.height ?? CARD_HEIGHT
    this.rect = {
      x: left,
      y: top,
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      toJSON: () => ({}),
    } as DOMRect
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }

  removeAttribute(name: string) {
    this.attributes.delete(name)
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null
  }

  appendChild(child: FakeElement) {
    child.parent = this
    this.children.push(child)
    return child
  }

  remove() {
    if (!this.parent) return
    this.parent.children = this.parent.children.filter((c) => c !== this)
    this.parent = null
  }

  cloneNode() {
    const copy = new FakeElement(this.tagName, this.rect)
    for (const [k, v] of this.attributes) copy.attributes.set(k, v)
    Object.assign(copy.style, this.style)
    return copy
  }

  getBoundingClientRect() {
    return this.rect
  }

  animate(frames: Keyframe[], options: KeyframeAnimationOptions) {
    const anim: RecordedAnimation = {
      frames,
      options,
      currentTime: 0,
      paused: false,
      cancelled: false,
      pause() {
        this.paused = true
      },
      cancel() {
        this.cancelled = true
      },
    }
    this.animations.push(anim)
    return anim as unknown as Animation
  }

  querySelector(selector: string): FakeElement | null {
    const match = selector.match(/^\[([a-z-]+)="([^"]+)"\]$/)
    if (!match) return null
    const [, attr, value] = match
    for (const child of this.children) {
      if (child.getAttribute(attr) === value) return child
      const nested = child.querySelector(selector)
      if (nested) return nested
    }
    return null
  }
}

function setupScene({
  previous,
  board,
  cards,
  played,
  scale = 1,
  viewportRect = { left: 0, top: 80, width: 1000, height: 500 },
  railRect = null,
  handOrigins = {},
  boardOffset = { x: 0, y: 80 },
}: {
  previous: Group[]
  board: Group[]
  cards: number[]
  played: boolean
  scale?: number
  viewportRect?: { left: number; top: number; width: number; height: number }
  railRect?: { left: number; top: number; width: number; height: number } | null
  handOrigins?: Record<number, { left: number; top: number; width?: number; height?: number }>
  boardOffset?: { x: number; y: number }
}) {
  const originalDocument = globalThis.document
  ;(
    globalThis as unknown as { document: { createElement: (tag: string) => FakeElement } }
  ).document = {
    createElement: (tag: string) => new FakeElement(tag),
  }

  const root = new FakeElement('div', { left: 0, top: 0, width: 1000, height: 760 })
  const view = new FakeElement('div', viewportRect)
  const cardEls = new Map<number, FakeElement>()

  for (const g of board) {
    g.cards.forEach((id, i) => {
      const el = new FakeElement('div', {
        left: boardOffset.x + g.x * scale,
        top: boardOffset.y + (g.y + i * CARD_STEP) * scale,
        width: CARD_WIDTH * scale,
        height: CARD_HEIGHT * scale,
      })
      el.setAttribute('data-review-card', String(id))
      if (cards.includes(id)) el.setAttribute('data-current', 'true')
      view.appendChild(el)
      cardEls.set(id, el)
    })
  }

  let rail: FakeElement | null = null
  if (railRect) {
    rail = new FakeElement('div', railRect)
    for (const [idStr, rect] of Object.entries(handOrigins)) {
      const el = new FakeElement('div', {
        left: rect.left,
        top: rect.top,
        width: rect.width ?? CARD_WIDTH,
        height: rect.height ?? CARD_HEIGHT,
      })
      el.setAttribute('data-origin', idStr)
      rail.appendChild(el)
    }
  }

  const step: ReplayStep = {
    cards,
    played,
    target: board.find((g) => g.cards.includes(cards[0]))!,
    board,
  }

  const motion = replayMotion(
    root as unknown as HTMLElement,
    view as unknown as HTMLElement,
    rail as unknown as HTMLElement | null,
    previous,
    step,
    scale,
  )

  const layer = root.children[0]
  const packet = layer.children[0]

  return {
    motion,
    root,
    view,
    rail,
    layer,
    packet,
    cardEls,
    restore() {
      ;(globalThis as unknown as { document: Document }).document = originalDocument
    },
  }
}

describe('replayMotion', () => {
  const restores: Array<() => void> = []

  afterEach(() => {
    while (restores.length) restores.pop()!()
  })

  it('glides board-to-board chunks above stationary cards without dissolve or clipPath', () => {
    const previous: Group[] = [
      { x: 100, y: 120, cards: [0, 1, 2, 3] },
      { x: 300, y: 100, cards: [10, 11, 12] },
    ]
    const board: Group[] = [
      { x: 100, y: 120, cards: [0, 1] },
      { x: 300, y: 100, cards: [10, 11, 12] },
      { x: 520, y: 140, cards: [2, 3] },
    ]
    const scene = setupScene({ previous, board, cards: [2, 3], played: false })
    restores.push(scene.restore)

    expect(scene.layer.style.zIndex).toBe('20')
    expect(scene.layer.style.clipPath).toBeUndefined()
    expect(scene.packet.children).toHaveLength(2)
    expect(scene.packet.animations).toHaveLength(1)

    const frames = scene.packet.animations[0].frames
    expect(frames.length).toBeGreaterThan(2)
    // Never dissolves or clips mid-flight.
    for (const frame of frames) {
      expect(frame).not.toHaveProperty('opacity')
      expect(frame).not.toHaveProperty('clipPath')
    }

    // Seeking mid-flight keeps packet visible and board targets hidden; arrival swaps cleanly.
    scene.motion.seek(TRAVEL / 2)
    expect(scene.packet.hidden).toBe(false)
    expect(scene.cardEls.get(2)!.style.visibility).toBe('hidden')
    expect(scene.cardEls.get(3)!.style.visibility).toBe('hidden')
    expect(scene.packet.animations[0].currentTime).toBe(TRAVEL / 2)

    scene.motion.seek(TRAVEL)
    expect(scene.packet.hidden).toBe(true)
    expect(scene.cardEls.get(2)!.style.visibility).toBe('')
    expect(scene.cardEls.get(3)!.style.visibility).toBe('')

    // Scrubbing backwards re-shows packet cleanly.
    scene.motion.seek(200)
    expect(scene.packet.hidden).toBe(false)
    expect(scene.cardEls.get(2)!.style.visibility).toBe('hidden')

    // Dispose cancels animations, restores visibility, and removes overlay.
    scene.motion.dispose()
    expect(scene.packet.animations[0].cancelled).toBe(true)
    expect(scene.cardEls.get(2)!.style.visibility).toBe('')
    expect(scene.root.children).toHaveLength(0)
  })

  it('crosses an impassable wall above the cards without fading or holding at either end', () => {
    const wall = { x: 300, y: 0, cards: Array.from({ length: 17 }, (_, i) => i + 10) }
    const scene = setupScene({
      previous: [wall, { x: 100, y: 120, cards: [1] }],
      board: [wall, { x: 500, y: 120, cards: [1] }],
      cards: [1],
      played: false,
    })
    restores.push(scene.restore)
    const [flight] = scene.packet.animations
    expect(flight.frames).toEqual([
      { transform: 'translate(100px,200px) scale(1)' },
      { transform: 'translate(500px,200px) scale(1)' },
    ])
    scene.motion.seek(TRAVEL / 2)
    expect(scene.packet.hidden).toBe(false)
    expect(flight.currentTime).toBe(TRAVEL / 2)
  })

  it('lifts a single card from its exact hand origin and scale', () => {
    const previous: Group[] = [{ x: 200, y: 100, cards: [0, 1, 2] }]
    const board: Group[] = [{ x: 200, y: 100, cards: [0, 1, 2, 3] }]
    const scene = setupScene({
      previous,
      board,
      cards: [3],
      played: true,
      scale: 0.75,
      railRect: { left: 0, top: 580, width: 1000, height: 140 },
      handOrigins: { 3: { left: 412, top: 604, width: CARD_WIDTH, height: CARD_HEIGHT } },
    })
    restores.push(scene.restore)

    const frames = scene.packet.animations[0].frames
    expect(frames[0].transform).toBe('translate(412px,604px) scale(1)')
    expect(frames.at(-1)!.transform).toContain('scale(0.75)')
    expect(scene.packet.animations[0].options.delay).toBe(0)
  })

  it('gathers multiple hand cards from their individual actual hand origins before gliding', () => {
    const previous: Group[] = []
    const board: Group[] = [{ x: 300, y: 120, cards: [13, 14, 15] }]
    const scene = setupScene({
      previous,
      board,
      cards: [13, 14, 15],
      played: true,
      scale: 0.8,
      railRect: { left: 0, top: 580, width: 1000, height: 140 },
      handOrigins: {
        13: { left: 260, top: 604 },
        14: { left: 340, top: 604 },
        15: { left: 420, top: 604 },
      },
    })
    restores.push(scene.restore)

    expect(scene.packet.animations[0].options.delay).toBeGreaterThan(0)
    // Each cloned card inside the packet animates from its own hand position.
    for (const copy of scene.packet.children) {
      expect(copy.animations).toHaveLength(1)
      expect(copy.animations[0].frames[0].transform).toContain('translate(')
      expect(copy.animations[0].frames[0].transform).toContain('scale(')
    }
  })

  it('handles public entry without hand rail visibly inside the table without clipping', () => {
    const previous: Group[] = [{ x: 200, y: 100, cards: [0, 1, 2] }]
    const board: Group[] = [{ x: 200, y: 100, cards: [0, 1, 2, 54] }]
    const scene = setupScene({
      previous,
      board,
      cards: [54],
      played: true,
      railRect: null,
    })
    restores.push(scene.restore)

    expect(scene.layer.style.clipPath).toBeUndefined()
    const firstTransform = String(scene.packet.animations[0].frames[0].transform)
    const match = firstTransform.match(/translate\(([-\d.]+)px,([-\d.]+)px\)/)
    expect(match).not.toBeNull()
    const startY = Number(match![2])
    // Starts visibly at the bottom of the viewport (top=80, height=500 -> bottom=580).
    expect(startY).toBeGreaterThanOrEqual(80)
    expect(startY + CARD_HEIGHT).toBeLessThanOrEqual(580)
  })

  it('animates stationary board shifts along BOTH X and Y axes and never clips covered insertions', () => {
    // Prepend card 0 before [1, 2, 3], AND shift another stack horizontally & vertically.
    const previous: Group[] = [
      { x: 200, y: 100, cards: [1, 2, 3] },
      { x: 400, y: 100, cards: [20, 21, 22] },
    ]
    const board: Group[] = [
      { x: 200, y: 100, cards: [0, 1, 2, 3] },
      { x: 480, y: 130, cards: [20, 21, 22] },
    ]
    const scene = setupScene({
      previous,
      board,
      cards: [0],
      played: true,
      railRect: { left: 0, top: 580, width: 1000, height: 140 },
      handOrigins: { 0: { left: 300, top: 610 } },
    })
    restores.push(scene.restore)

    // Covered insertion packet has NO clipPath animation mid-flight.
    expect(scene.packet.animations).toHaveLength(1)
    for (const frame of scene.packet.animations[0].frames) {
      expect(frame).not.toHaveProperty('clipPath')
    }

    // Covered cards below 0 shift down by CARD_STEP (old.y - new.y = -CARD_STEP).
    const card1Anim = scene.cardEls.get(1)!.animations[0]
    expect(card1Anim.frames[0].transform).toBe(`translate(0px,${-CARD_STEP}px)`)

    // Stationary stack shifted in BOTH x (-80) and y (-30).
    const card20Anim = scene.cardEls.get(20)!.animations[0]
    expect(card20Anim.frames[0].transform).toBe('translate(-80px,-30px)')
  })

  it('clamps offscreen board origins cleanly to the visible viewport edge', () => {
    const previous: Group[] = [{ x: 200, y: -400, cards: [5] }]
    const board: Group[] = [{ x: 200, y: 120, cards: [5] }]
    const scene = setupScene({
      previous,
      board,
      cards: [5],
      played: false,
      viewportRect: { left: 0, top: 80, width: 1000, height: 500 },
    })
    restores.push(scene.restore)

    const firstTransform = String(scene.packet.animations[0].frames[0].transform)
    const match = firstTransform.match(/translate\(([-\d.]+)px,([-\d.]+)px\)/)
    expect(match).not.toBeNull()
    expect(Number(match![2])).toBe(80)
  })

  it('places noncontiguous incoming cards [0, 4] wrapping [1, 2, 3] into exact slots without jumps', () => {
    const previous: Group[] = [{ x: 240, y: 120, cards: [1, 2, 3] }]
    const board: Group[] = [{ x: 240, y: 120, cards: [0, 1, 2, 3, 4] }]
    const scene = setupScene({
      previous,
      board,
      cards: [0, 4],
      played: true,
      scale: 1,
      railRect: { left: 0, top: 580, width: 1000, height: 140 },
      handOrigins: {
        0: { left: 260, top: 610 },
        4: { left: 420, top: 610 },
      },
    })
    restores.push(scene.restore)

    expect(scene.packet.dataset.noncontiguous).toBe('')
    expect(scene.packet.children).toHaveLength(2)
    // Card 0 sits at top: 0px, card 4 sits at top: 4 * CARD_STEP inside the packet.
    expect(scene.packet.children[0].style.top).toBe('0px')
    expect(scene.packet.children[1].style.top).toBe(`${4 * CARD_STEP}px`)
    // Final packet frame lands exactly at card 0's screen position (x=240, y=80+120=200).
    expect(scene.packet.animations[0].frames.at(-1)!.transform).toBe(
      'translate(240px,200px) scale(1)',
    )
    // Wrapped stationary cards [1, 2, 3] shift down smoothly by CARD_STEP.
    for (const id of [1, 2, 3]) {
      expect(scene.cardEls.get(id)!.animations[0].frames[0].transform).toBe(
        `translate(0px,${-CARD_STEP}px)`,
      )
    }
  })
})
