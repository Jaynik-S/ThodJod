import type { Game } from '@thodjod/game-engine'
import type { BoardChange, Group, TurnReplay } from '@thodjod/shared'
import type { Room } from './room.js'

export type ReplayDraft = { changes: BoardChange[]; overflow: number }

// Bound even an untimed turn. Never advertise a partial replay as a complete one.
const maxEdits = 1024

function change(before: Group[], after: Group[]): BoardChange | undefined {
  const old = new Map(before.map((g, i) => [g.cards[0], i]))
  const kept = new Set<number>()
  const added: BoardChange['added'] = []
  for (const [index, group] of after.entries()) {
    const i = old.get(group.cards[0])
    const prev = i === undefined ? undefined : before[i]
    if (
      i !== undefined &&
      prev &&
      prev.x === group.x &&
      prev.y === group.y &&
      prev.cards.length === group.cards.length &&
      prev.cards.every((id, j) => id === group.cards[j])
    )
      kept.add(i)
    else added.push([index, group])
  }
  const removed = before.flatMap((_, i) => (kept.has(i) ? [] : [i]))
  if (removed.length || added.length) return { removed, added }
}

// Called only after the engine accepts an action. Keep a journal independent of
// its sliding undo window. Only board data can cross into the replay archive.
export function recordTurn(room: Room, prev: Game, next: Game, type: string): number | undefined {
  if (type === 'reset') {
    delete room.replayDraft
    return
  }
  const draft = room.replayDraft ?? { changes: [], overflow: 0 }
  if (type === 'undo') {
    if (draft.overflow) draft.overflow--
    else draft.changes.pop()
    return
  }
  // Legacy saves may be partway through a turn with no journal.
  if (!room.replayDraft && (prev.undo.length || change(prev.turnStart, prev.board))) return
  const edit = change(prev.board, next.board)
  if (next.turn === prev.turn) {
    if (!edit) return
    if (draft.changes.length < maxEdits) draft.changes.push(edit)
    else draft.overflow++
    room.replayDraft = draft
    return
  }
  if (draft.overflow || (!edit && !draft.changes.length)) return
  const replay: TurnReplay = {
    start: prev.turnStart,
    changes: edit ? [...draft.changes, edit] : draft.changes,
  }
  room.replays ??= {}
  room.replays[prev.turn] = replay
  return prev.turn
}
