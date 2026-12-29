import type { Group, RoomView } from '@thodjod/shared'
import { livePlay } from '../table/playMotion'
import type { SoundId } from './audio'

export type ScheduledCue = {
  readonly id: SoundId
  readonly delayMs: number
  readonly gain?: number
}

function boardsEqual(a: readonly Group[], b: readonly Group[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    const ga = a[i]!
    const gb = b[i]!
    if (ga.x !== gb.x || ga.y !== gb.y || ga.cards.length !== gb.cards.length) return false
    for (let j = 0; j < ga.cards.length; j++) {
      if (ga.cards[j] !== gb.cards[j]) return false
    }
  }
  return true
}

/**
 * Computes the sound cues triggered by a single authoritative RoomView transition.
 * Returns an empty list on initial load, reconnects across rooms, or non-gameplay updates.
 */
export function detectRoomSounds(
  previous: RoomView | null,
  current: RoomView | null,
): ScheduledCue[] {
  if (!previous || !current) return []
  if (previous.code !== current.code || previous.me !== current.me) return []

  const before = previous.game
  const after = current.game
  if (!after) return []

  const cues: ScheduledCue[] = []
  let nextSlotMs = 0

  // 1. Card plays (1 card or 3-card set) — works for both local and opponent plays.
  const played = livePlay(previous, current)
  if (played) {
    const local = played.player === current.me
    const isTrio = played.cards.length === 3
    cues.push({
      id: isTrio ? 'trio' : 'single',
      delayMs: 0,
      gain: local ? 1 : 0.75,
    })
    nextSlotMs = isTrio ? 420 : 320
  } else if (
    before?.active &&
    previous.version + 1 === current.version &&
    before.turn + 1 === after.turn &&
    after.pileCount === before.pileCount - 1
  ) {
    // 2. Manual draw, auto-draw, or host-skip draw.
    const local = before.active === current.me
    cues.push({
      id: 'draw',
      delayMs: 0,
      gain: local ? 1 : 0.65,
    })
    nextSlotMs = 300
  } else if (
    before?.active &&
    after.active &&
    previous.version + 1 === current.version &&
    before.turn === after.turn &&
    before.active !== current.me &&
    !boardsEqual(before.board, after.board)
  ) {
    // 3. Quiet tactile feedback when the active opponent slides stacks on the shared board.
    cues.push({
      id: 'move',
      delayMs: 0,
      gain: 0.65,
    })
  }

  // 4. Time extension confirmed for the local player.
  if (
    before?.active &&
    after.active &&
    before.turn === after.turn &&
    before.extensionsLeft !== undefined &&
    after.extensionsLeft !== undefined &&
    after.extensionsLeft < before.extensionsLeft
  ) {
    cues.push({ id: 'extend', delayMs: 0 })
  }

  // 5. Game over vs. midgame player finish (never play both together).
  if (before?.active && after.active === null) {
    cues.push({ id: 'end', delayMs: nextSlotMs })
    return cues
  }

  if (before?.active && after.active) {
    const prevRanks = new Map(previous.players.map((p) => [p.id, p.rank]))
    const newlyFinished = current.players.some(
      (p) => p.rank !== null && prevRanks.get(p.id) === null,
    )
    if (newlyFinished) {
      cues.push({ id: 'finish', delayMs: nextSlotMs })
      nextSlotMs += 680
    }
  }

  // 6. Local player's turn starts (game start or turn passing to us).
  if (
    after.active === current.me &&
    (!before || before.active !== current.me || before.turn !== after.turn)
  ) {
    cues.push({ id: 'turn', delayMs: nextSlotMs })
  }

  return cues
}
