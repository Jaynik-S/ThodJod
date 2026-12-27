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
