import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import type { Action } from '@thodjod/shared'
import { execute, join, newRoom, tick, view } from './room.js'

function table() {
  const room = newRoom('CLOCK', 0)
  const host = join(room, 'Jay', 0).seat.id
  const guest = join(room, 'Mira', 0).seat.id
  const act = (actor: string, action: Action, now: number) =>
    execute(room, actor, { action, version: room.version, id: randomUUID() }, now)
  act(host, { type: 'start' }, 0)
  const active = room.game!.active!
  const other = active === host ? guest : host
  return { room, host, active, other, act }
}

it('resets the deadline without changing the turn or draft and limits each seat across turns', () => {
  const { room, host, active, other, act } = table()
  const extend = { type: 'extend' } as const
  expect(() => act(active, extend, 1)).toThrow(/off/)
  act(host, { type: 'timer', timer: { mode: 'auto', seconds: 10 } }, 100)
  expect(() => act(other, extend, 300)).toThrow(/your turn/)
  const before = structuredClone(room.game)
  act(active, extend, 9000)
  expect(room.deadline).toBe(19000)
  expect(room.game).toEqual(before)
  expect(tick(room, 10100)).toBe(false)
  expect(view(structuredClone(room), active, 10100).game?.extensionsLeft).toBe(2)
  expect(view(room, other, 10100).game?.extensionsLeft).toBe(3)
  act(active, { type: 'draw' }, 11000)
  act(other, { type: 'draw' }, 12000)
  act(active, extend, 13000)
  act(host, { type: 'timer', timer: { mode: 'grace', seconds: 5 } }, 14000)
  act(active, extend, 20000)
  expect(() => act(host, { type: 'skip' }, 21000)).toThrow(/not expired/)
  expect(() => act(active, extend, 22000)).toThrow(/No time extensions/)
  expect(room.deadline).toBe(25000)
  expect(view(room, active, 22000).game?.extensionsLeft).toBe(0)
  room.game!.active = null
  act(host, { type: 'rematch' }, 23000)
  act(host, { type: 'start' }, 24000)
  expect(view(room, active, 24000).game?.extensionsLeft).toBe(3)
})

it('does not allow a late reset to prevent automatic draw', () => {
  const { room, host, active, act } = table()
  act(host, { type: 'timer', timer: { mode: 'auto', seconds: 5 } }, 0)
  expect(() => act(active, { type: 'extend' }, 5000)).toThrow(/expired/)
  expect(tick(room, 5000)).toBe(true)
  expect(view(room, active, 5000).game?.extensionsLeft).toBe(3)
  expect(room.history.at(-1)).toMatchObject({ kind: 'auto', playerId: active, turn: 1 })
})
