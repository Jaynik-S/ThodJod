import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { commandSchema, type Action } from '@thodjod/shared'
import { execute, join, newRoom, view } from './room'

it('limits rematches to the host after game over and starts a clean game with reserved seats', () => {
  const r = newRoom('AGAIN', 0)
  const seats = ['Host', 'Guest', 'Offline', 'Leaving'].map((name) => join(r, name, 0).seat)
  const send = (action: Action, at: number, actor = r.host) =>
    execute(r, actor, commandSchema.parse({ id: randomUUID(), version: r.version, action }), at)
  const rematch = { type: 'rematch' } as const
  expect(() => send(rematch, 1)).toThrow(/Finish the game/)
  send({ type: 'lock', locked: true }, 2)
  send({ type: 'timer', timer: { mode: 'auto', seconds: 10 } }, 3)
  send({ type: 'handSize', handSize: 7 }, 4)
  send({ type: 'start' }, 5)
  expect(() => send(rematch, 6)).toThrow(/Finish the game/)
  r.game!.pile = [r.game!.pile[0]]
  send({ type: 'draw' }, 7, r.game!.active!)
  expect(r.game!.active).toBeNull()
  expect(Object.keys(r.draws!)).toHaveLength(1)
  expect(Object.keys(r.drawnCards!)).toHaveLength(1)
  expect(() => send(rematch, 8, seats[1].id)).toThrow(/host/)
  seats[2].offline = 9
  send({ type: 'leave' }, 10, seats[3].id)
  expect(r.players).toHaveLength(4)
  send(rematch, 11)
  expect(r.players).toEqual(seats.slice(0, 3))
  expect(r).toMatchObject({
    game: null,
    locked: true,
    deadline: null,
    history: [{ at: 11, text: 'Returned to the lobby' }],
    reviewFrom: 1,
  })
  expect(r.draws).toEqual({})
  expect(r.drawnCards).toBeUndefined()
  expect(r.replays).toBeUndefined()
  expect(r.gameStartedAt).toBeUndefined()
  expect(r.gameEndedAt).toBeUndefined()
  send({ type: 'start' }, 12)
  const next = view(r, r.host, 13)
  expect(next.gameStartedAt).toBe(12)
  expect(next.gameEndedAt).toBeUndefined()
  expect(next.game?.hand).toHaveLength(7)
  expect(next.game?.deadline).toBe(10012)
  expect(next.players.every((p) => p.rank === null)).toBe(true)
})
