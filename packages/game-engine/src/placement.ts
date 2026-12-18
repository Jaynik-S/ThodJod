import type { Group } from '@thodjod/shared'
import { BOARD_HEIGHT, CARD_HEIGHT, CARD_STEP, GROUP_WIDTH, MAX_X, MAX_Y } from './types.js'

const OUTER_X = 15
const OUTER_Y = 12
const COMFORT_GAP_X = 20
const COMFORT_GAP_Y = 16
const TIGHT_GAP = 4

type Rect = {
  x: number
  y: number
  w: number
  h: number
}

export function groupHeight(cardCount: number): number {
  const count = Math.max(1, cardCount)
  return CARD_HEIGHT + CARD_STEP * (count - 1)
}

function rectsOverlap(a: Rect, b: Rect, gapX: number, gapY: number): boolean {
  return (
    a.x < b.x + b.w + gapX &&
    a.x + a.w + gapX > b.x &&
    a.y < b.y + b.h + gapY &&
    a.y + a.h + gapY > b.y
  )
}

function hasCollision(
  candidate: Rect,
  occupied: readonly Rect[],
  gapX: number,
  gapY: number,
): boolean {
  for (let i = 0; i < occupied.length; i++) {
    if (rectsOverlap(candidate, occupied[i]!, gapX, gapY)) {
      return true
    }
  }
  return false
}

function uniqueSortedInRange(values: Iterable<number>, min: number, max: number): number[] {
  const set = new Set<number>()
  for (const v of values) {
    if (Number.isFinite(v) && v >= min && v <= max) {
      set.add(v)
    }
  }
  return Array.from(set).sort((a, b) => a - b)
}

function buildXCandidates(occupied: readonly Rect[], gapX: number, padded: boolean): number[] {
  const minX = padded ? OUTER_X : 0
  const maxX = padded ? MAX_X - OUTER_X : MAX_X
  const stepX = GROUP_WIDTH + Math.max(gapX, TIGHT_GAP)
  const xs: number[] = []

  for (let x = minX; x <= maxX; x += stepX) {
    xs.push(x)
  }
  if (!padded) {
    xs.push(0, MAX_X)
  }

  for (let i = 0; i < occupied.length; i++) {
    const r = occupied[i]!
    xs.push(r.x, r.x + r.w + gapX, r.x - GROUP_WIDTH - gapX)
  }

  return uniqueSortedInRange(xs, minX, maxX)
}

function buildYCandidates(
  occupied: readonly Rect[],
  newHeight: number,
  gapY: number,
  padded: boolean,
  allowOverflow: boolean,
): number[] {
  const minY = padded ? OUTER_Y : 0
  const insideMaxY = Math.max(minY, BOARD_HEIGHT - newHeight - (padded ? OUTER_Y : 0))
  const rowPitch = newHeight + Math.max(gapY, COMFORT_GAP_Y)

  let maxBottom = BOARD_HEIGHT
  for (let i = 0; i < occupied.length; i++) {
    const bottom = occupied[i]!.y + occupied[i]!.h
    if (bottom > maxBottom) maxBottom = bottom
  }

  const maxY = allowOverflow ? MAX_Y : insideMaxY
  const limitY = allowOverflow ? Math.min(MAX_Y, maxBottom + COMFORT_GAP_Y + rowPitch) : insideMaxY
  const ys: number[] = []

  for (let y = minY; y <= limitY; y += rowPitch) {
    ys.push(y)
  }
  if (!padded && !allowOverflow) {
    ys.push(0, insideMaxY)
  }

  for (let i = 0; i < occupied.length; i++) {
    const r = occupied[i]!
    ys.push(r.y, r.y + r.h + gapY, r.y - newHeight - gapY)
  }

  return uniqueSortedInRange(ys, minY, maxY)
}

function searchSpace(
  occupied: readonly Rect[],
  newHeight: number,
  gapX: number,
  gapY: number,
  padded: boolean,
  allowOverflow: boolean,
): { x: number; y: number } | null {
  const xs = buildXCandidates(occupied, gapX, padded)
  const ys = buildYCandidates(occupied, newHeight, gapY, padded, allowOverflow)

  for (let yi = 0; yi < ys.length; yi++) {
    const y = ys[yi]!
    for (let xi = 0; xi < xs.length; xi++) {
      const x = xs[xi]!
      const candidate: Rect = { x, y, w: GROUP_WIDTH, h: newHeight }
      if (!hasCollision(candidate, occupied, gapX, gapY)) {
        return { x, y }
      }
    }
  }
  return null
}

export function findOpenSpace(
  board: readonly Group[],
  cardCount: number,
): { x: number; y: number } {
  const newHeight = groupHeight(cardCount)
  const occupied: Rect[] = board.map((group) => ({
    x: group.x,
    y: group.y,
    w: GROUP_WIDTH,
    h: groupHeight(group.cards.length),
  }))

  const passes: readonly [number, number, boolean][] = [
    [COMFORT_GAP_X, COMFORT_GAP_Y, true],
    [TIGHT_GAP, TIGHT_GAP, false],
    [0, 0, false],
  ]

  // Start near the middle and alternate heights to leave room for runs to grow.
  // Only new melds use this preference. Existing positions are never adjusted.
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 13; i++) {
      const column = Math.ceil(i / 2) * (i % 2 ? 1 : -1)
      const x = MAX_X / 2 + column * 103 + (row ? 8 : -8)
      const y = 34 + row * 229 + (((column + 6) * 37 + row * 19) % 67)
      const candidate = { x, y, w: GROUP_WIDTH, h: newHeight }
      if (
        y + newHeight <= BOARD_HEIGHT &&
        !hasCollision(candidate, occupied, COMFORT_GAP_X, COMFORT_GAP_Y)
      )
        return { x, y }
    }
  }

  // 1. Prefer fitting inside the nominal 1360x500 board without overlap.
  for (const [gapX, gapY, padded] of passes) {
    const spot = searchSpace(occupied, newHeight, gapX, gapY, padded, false)
    if (spot) return spot
  }

  // 2. Allow vertical overflow below y = 500 when nominal board is full.
  for (const [gapX, gapY, padded] of passes) {
    const spot = searchSpace(occupied, newHeight, gapX, gapY, padded, true)
    if (spot) return spot
  }

  // Fallback: place below the lowest stack, clamped to MAX_Y.
  let maxBottom = 0
  for (let i = 0; i < occupied.length; i++) {
    const bottom = occupied[i]!.y + occupied[i]!.h
    if (bottom > maxBottom) maxBottom = bottom
  }
  return { x: OUTER_X, y: Math.min(MAX_Y, maxBottom + COMFORT_GAP_Y) }
}
