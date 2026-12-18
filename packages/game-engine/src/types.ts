import type { Group } from '@thodjod/shared'

export const TOTAL_CARDS = 156
export const HAND_SIZE = 12
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 8
export const UNDO_LIMIT = 40

export const BOARD_WIDTH = 1360
export const BOARD_HEIGHT = 500
export const GROUP_WIDTH = 70
export const CARD_HEIGHT = 94
export const CARD_STEP = 27
export const MAX_X = BOARD_WIDTH - GROUP_WIDTH
export const MAX_Y = 30000

export type Placement = {
  id: string
  rank: number
}

export type Game = {
  board: Group[]
  hands: Record<string, number[]>
  pile: number[]
  active: string | null
  turn: number
  startedAt: number
  placements: Placement[]
  undo: Group[][]
  order: string[]
  turnStart: Group[]
}

export function isValidCardId(card: number): boolean {
  return Number.isInteger(card) && card >= 0 && card < TOTAL_CARDS
}

export function cloneGroup(group: Group): Group {
  return {
    x: group.x,
    y: group.y,
    cards: group.cards.slice(),
  }
}

export function cloneBoard(board: readonly Group[]): Group[] {
  return board.map(cloneGroup)
}

export function cloneHands(
  hands: Readonly<Record<string, readonly number[]>>,
): Record<string, number[]> {
  const next: Record<string, number[]> = {}
  for (const [id, cards] of Object.entries(hands)) {
    next[id] = cards.slice()
  }
  return next
}

export function clonePlacements(placements: readonly Placement[]): Placement[] {
  return placements.map((entry) => ({ id: entry.id, rank: entry.rank }))
}

export function cloneUndo(undo: readonly (readonly Group[])[]): Group[][] {
  return undo.map((snapshot) => cloneBoard(snapshot))
}
