import { expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import type { Action } from '@thodjod/shared'
import { execute, join, newRoom, restoreGameTimes, tick, view } from './room.js'

function setup(count = 2) {
  const room = newRoom('CLOCK', 0)
  for (let i = 0; i < count; i++) join(room, 'Seat ' + i, 100)
  function send(action: Action, now: number, actor = room.host) {
    execute(room, actor, { id: randomUUID(), version: room.version, action }, now)
  }
  send({ type: 'start' }, 1000)
  return { room, send }
}

it('keeps the original start across turns, history eviction and restore', () => {
  const { room, send } = setup()
  send({ type: 'draw' }, 2000, room.game!.active!)
  expect(room.game!.startedAt).toBe(2000)
  room.history = []
  const restored = structuredClone(room)
  restoreGameTimes(restored)
  const snapshot = view(restored, room.host, 5000)
  expect(snapshot.gameStartedAt).toBe(1000)
  expect(snapshot.game?.turnStartedAt).toBe(2000)
  expect(snapshot.gameEndedAt).toBeUndefined()
})

it('freezes at host end even though the engine retains the last turn start', () => {
  const { room, send } = setup(3)
  const game = room.game!
  game.hands[game.active!] = [0, 1, 2]
  send({ type: 'meld', cards: [0, 1, 2] }, 2000, game.active!)
  expect(room.gameEndedAt).toBeUndefined()
  send({ type: 'end' }, 9000)
  expect(room.game!.startedAt).toBe(2000)
  expect(view(room, room.host, 15000).gameEndedAt).toBe(9000)
  delete room.gameStartedAt
  delete room.gameEndedAt
  restoreGameTimes(room)
  expect(room).toMatchObject({ gameStartedAt: 1000, gameEndedAt: 9000 })
})

it('freezes when host removal leaves one player', () => {
  const { room, send } = setup()
  const target = room.players[1]!
  target.offline = 2000
  send({ type: 'remove', id: target.id }, 3000)
  expect(room.gameEndedAt).toBe(3000)
})

it('freezes on the last automatic draw and retains a stable legacy start estimate', () => {
  const { room, send } = setup()
  send({ type: 'draw' }, 3000, room.game!.active!)
  send({ type: 'timer', timer: { mode: 'auto', seconds: 5 } }, 4000)
  delete room.gameStartedAt
  room.history = room.history.slice(-2)
  restoreGameTimes(room)
  room.game!.pile = [52]
  tick(room, 9000)
  room.history = []
  restoreGameTimes(room)
  expect(room).toMatchObject({ gameStartedAt: 3000, gameEndedAt: 9000 })
})

it('accumulates completed turns across rotations, persists through JSON, and keeps totals numeric for legacy rooms', () => {
  const { room, send } = setup(3)
  const viewer = room.host
  const timeOf = (r: typeof room, id: string, now = 99999) =>
    view(r, id, now).players.find((p) => p.id === id)!.timeUsedMs

  // Before any turn completes, everyone reports numeric 0.
  expect(room.turnTotalsMs).toBeUndefined()
  expect(view(room, viewer, 1500).players.map((p) => p.timeUsedMs)).toEqual([0, 0, 0])

  const first = room.game!.active!
  send({ type: 'draw' }, 2500, first) // +1500
  const afterFirst = room.turnTotalsMs!
  expect(afterFirst).toEqual({ [first]: 1500 })

  const second = room.game!.active!
  send({ type: 'draw' }, 5000, second) // +2500
  // Previous totals object must remain unmutated.
  expect(afterFirst).toEqual({ [first]: 1500 })
  expect(room.turnTotalsMs).not.toBe(afterFirst)

  const third = room.game!.active!
  send({ type: 'draw' }, 9000, third) // +4000
  expect(room.game!.active).toBe(first)

  // Second rotation credits cumulative totals on top of prior turns.
  send({ type: 'draw' }, 10200, first) // +1200 -> 2700
  const reloaded: typeof room = JSON.parse(JSON.stringify(room))
  restoreGameTimes(reloaded)
  expect(timeOf(reloaded, first, 99999)).toBe(2700)
  expect(timeOf(reloaded, second, 99999)).toBe(2500)
  expect(timeOf(reloaded, third, 99999)).toBe(4000)

  // Legacy persisted room without turnTotalsMs reports 0 for all seats.
  const legacy: typeof room = JSON.parse(JSON.stringify(room))
  delete legacy.turnTotalsMs
  restoreGameTimes(legacy)
  expect(view(legacy, viewer, 12000).players.map((p) => p.timeUsedMs)).toEqual([0, 0, 0])
})

it('does not credit same-turn edits or extensions early and includes extension and grace overtime', () => {
  const { room, send } = setup(2)
  const active = room.game!.active!
  const other = room.players.find((p) => p.id !== active)!.id
  const timeOf = (id: string, now = 99999) =>
    view(room, id, now).players.find((p) => p.id === id)!.timeUsedMs

  // Play a meld to put a group on the board and advance to other player.
  room.game!.hands[active] = [0, 1, 2, 3, 4]
  send({ type: 'meld', cards: [0, 1, 2] }, 2000, active) // +1000
  expect(room.turnTotalsMs).toEqual({ [active]: 1000 })

  // Enable grace timer, make same-turn draft edits, undo, reset, and extend.
  send({ type: 'timer', timer: { mode: 'grace', seconds: 5 } }, 3000)
  send({ type: 'move', card: 0, to: null, index: 0, x: 100, y: 100 }, 3500, other)
  send({ type: 'undo' }, 4000, other)
  send({ type: 'move', card: 0, to: null, index: 0, x: 120, y: 120 }, 4500, other)
  send({ type: 'reset' }, 5000, other)
  send({ type: 'extend' }, 6000, other)
  expect(timeOf(other, 10000)).toBe(0)
  expect(room.turnTotalsMs).toEqual({ [active]: 1000 })

  // Let grace deadline (6000 + 5000 = 11000) expire and skip after overtime.
  expect(tick(room, 15000)).toBe(false)
  send({ type: 'skip' }, 15000)
  // Full turn from 2000 to 15000 (including draft edits, extension, grace, overtime).
  expect(timeOf(other)).toBe(13000)
  expect(timeOf(active)).toBe(1000)

  // Switch to auto mode and trigger a late tick; include overtime up to tick time.
  send({ type: 'timer', timer: { mode: 'auto', seconds: 5 } }, 16000)
  expect(tick(room, 25000)).toBe(true) // turn started at 15000 -> +10000
  expect(timeOf(active)).toBe(11000)
})

it('clamps negative turn deltas to zero on clock regression', () => {
  const { room, send } = setup(2)
  const active = room.game!.active!
  send({ type: 'draw' }, 500, active) // startedAt was 1000
  expect(room.turnTotalsMs).toEqual({ [active]: 0 })
  expect(view(room, active, 600).players.find((p) => p.id === active)!.timeUsedMs).toBe(0)
})

it('credits final turn once on host end, removals, and clears totals on rematch', () => {
  const { room, send } = setup(4)
  const first = room.game!.active!
  room.game!.hands[first] = [0, 1, 2]
  send({ type: 'meld', cards: [0, 1, 2] }, 2000, first) // +1000, 3 players remain
  const second = room.game!.active!
  const third = room.players.find((p) => p.id !== first && p.id !== second)!.id

  // Removing a non-active disconnected player does not end the active player's turn.
  room.host = second
  room.players.find((p) => p.id === third)!.offline = 3000
  send({ type: 'remove', id: third }, 4000)
  expect(room.game!.active).toBe(second)
  expect(room.turnTotalsMs).toEqual({ [first]: 1000 })

  // Host end credits the active player's partial turn exactly once.
  send({ type: 'end' }, 9000)
  expect(room.turnTotalsMs).toEqual({ [first]: 1000, [second]: 7000 })
  expect(tick(room, 20000)).toBe(false)
  expect(room.turnTotalsMs).toEqual({ [first]: 1000, [second]: 7000 })

  // Rematch clears turnTotalsMs back to 0.
  send({ type: 'rematch' }, 21000)
  expect(room.turnTotalsMs).toBeUndefined()
  expect(view(room, room.host, 22000).players.map((p) => p.timeUsedMs)).toEqual([0, 0, 0])
  send({ type: 'start' }, 23000)
  expect(view(room, room.host, 24000).players.map((p) => p.timeUsedMs)).toEqual([0, 0, 0])
})

it('credits the active player when removal ends the game or removes the active seat', () => {
  // Removing the non-active seat in a 2-player game ends the game and credits active.
  const two = setup(2)
  const activeTwo = two.room.game!.active!
  two.room.host = activeTwo
  const otherTwo = two.room.players.find((p) => p.id !== activeTwo)!.id
  two.room.players.find((p) => p.id === otherTwo)!.offline = 1500
  two.send({ type: 'remove', id: otherTwo }, 3500)
  expect(two.room.game!.active).toBeNull()
  expect(two.room.turnTotalsMs).toEqual({ [activeTwo]: 2500 })
  expect(view(two.room, activeTwo, 10000).players[0]!.timeUsedMs).toBe(2500)

  // Removing the active disconnected seat in a 3-player game credits that seat and advances.
  const three = setup(3)
  const activeThree = three.room.game!.active!
  const hostThree = three.room.players.find((p) => p.id !== activeThree)!.id
  three.room.host = hostThree
  three.room.players.find((p) => p.id === activeThree)!.offline = 1500
  three.send({ type: 'remove', id: activeThree }, 4000, hostThree)
  expect(three.room.game!.active).not.toBe(activeThree)
  expect(three.room.turnTotalsMs).toEqual({ [activeThree]: 3000 })
})
