import type { Group } from '@thodjod/shared'
import { CARD_WIDTH, groupHeight, MAX_BOARD_X, MAX_BOARD_Y } from './model'

export type Point = { x: number; y: number }

export function marqueeSelection(board: readonly Group[], start: Point, end: Point) {
  const left = Math.min(start.x, end.x)
  const top = Math.min(start.y, end.y)
  const right = Math.max(start.x, end.x)
  const bottom = Math.max(start.y, end.y)
  const ids = new Set<number>()
  for (const group of board) {
    if (
      group.x <= right &&
      group.x + CARD_WIDTH >= left &&
      group.y <= bottom &&
      group.y + groupHeight(group.cards.length) >= top
    ) {
      ids.add(group.cards[0])
    }
  }
  return { ids, box: { left, top, width: right - left, height: bottom - top } }
}

// Clamp the displacement once for the entire selection, including loose cards.
export function selectionDelta(groups: readonly Group[], start: Point, end: Point) {
  let dx = Math.round(end.x - start.x)
  let dy = Math.round(end.y - start.y)
  for (const { x, y } of groups) {
    dx = Math.max(-x, Math.min(MAX_BOARD_X - x, dx))
    dy = Math.max(-y, Math.min(MAX_BOARD_Y - y, dy))
  }
  return { dx, dy }
}
