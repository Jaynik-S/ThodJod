import type { GameAction, Group } from '@thodjod/shared'
import { cloneBoard, isValidCardId, MAX_X, MAX_Y } from './types.js'

export function translateGroups(
  board: readonly Group[],
  { groupIds, dx, dy }: Extract<GameAction, { type: 'moveGroups' }>,
): Group[] {
  const remaining = new Set(groupIds)
  if (!remaining.size || remaining.size !== groupIds.length || !groupIds.every(isValidCardId)) {
    throw new Error('Invalid stack selection')
  }
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) {
    throw new Error('Invalid displacement')
  }

  // Only stack heads identify groups. Never resolve a suffix or a merge target here.
  const next = cloneBoard(board)
  for (const group of next) {
    if (!remaining.delete(group.cards[0])) continue
    group.x += dx
    group.y += dy
    if (group.x < 0 || group.x > MAX_X || group.y < 0 || group.y > MAX_Y) {
      throw new Error('Stack outside board')
    }
  }
  if (remaining.size) throw new Error('Selected stack not found')
  return next
}
