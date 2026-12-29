import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { assertConservation } from '@thodjod/game-engine'
import type { Action } from '@thodjod/shared'
import { execute, join, newRoom, tick, view } from './room.js'

function fixture(count: number) {
  const room = newRoom('CARDS', 0)
  const host = join(room, 'Host', 0).seat.id
  const actor = join(room, 'Player', 0).seat.id
  const act = (id: string, action: Action, now = 0) =>
    execute(room, id, { action, version: room.version, id: randomUUID() }, now)
  act(host, { type: 'start' })
  const g = room.game!
  g.active = actor
  g.turnStart = [{ x: 10, y: 10, cards: [1, 2, 3, 4] }]
  g.board = structuredClone(g.turnStart)
  const rest = Array.from({ length: 156 }, (_, i) => i).filter((i) => i === 0 || i > 4)
  g.pile = rest.splice(0, count)
  g.hands = { [host]: rest.splice(0, 76), [actor]: rest }
  assertConservation(g)
  return { room, host, actor, act, g }
}

for (const path of ['draw', 'grace', 'auto', 'disconnect'] as const) {
  for (const validity of ['valid', 'invalid'] as const) {
    it.each([0, 1, 2])(
      `${path} (${validity}) with %i cards left commits precisely one turn`,
      (count) => {
        const { room, host, actor, act, g } = fixture(count)
        const manual = path === 'draw'
        const isValid = validity === 'valid'
        if (path === 'grace' || path === 'auto')
          act(host, { type: 'timer', timer: { mode: path, seconds: 5 } })
        act(
          actor,
          { type: 'move', card: isValid ? 1 : 3, to: null, index: 0, x: 70, y: 50 },
          path === 'grace' ? 5100 : 100,
        )
        const draft = room.game!.board
        if (manual) act(actor, { type: 'draw' }, 200)
        else if (path === 'grace') act(host, { type: 'skip' }, 5200)
        else {
          if (path === 'disconnect') act(actor, { type: 'leave' }, 200)
          expect(tick(room, path === 'auto' ? 5000 : 60200)).toBe(true)
        }
        const next = room.game!
        expect(tick(room, next.startedAt)).toBe(false)
        expect(next).toMatchObject({
          active: count > 1 ? host : null,
          turn: 2,
          undo: [],
          pile: g.pile.slice(1),
        })
        expect(next.board).toEqual(isValid ? draft : g.turnStart)
        expect(next.turnStart).toEqual(next.board)
        expect(next.hands).toEqual({
          ...g.hands,
          [actor]: [...g.hands[actor], ...g.pile.slice(0, 1)],
        })
        expect(room.draws).toEqual(
          count
            ? { [actor]: [{ turn: 1, hand: g.hands[actor], auto: !manual, board: g.turnStart }] }
            : {},
        )
        const wire = view(room, host, 61000)
        expect(wire).not.toHaveProperty('draws')
        expect(wire).not.toHaveProperty('drawnCards')
        expect(JSON.stringify(wire)).not.toContain('"drawnCard"')
        expect(wire.history.filter((e) => e.text.includes('drew'))).toHaveLength(count ? 1 : 0)
        expect(wire.history.every((e) => !e.cards && !e.groups)).toBe(true)
        const drawEntry = wire.history.find((e) =>
          count ? e.text.includes('drew') : e.text.includes('The draw pile is empty'),
        )!
        expect('drawnCard' in drawEntry).toBe(false)
        const actorWire = view(room, actor, 61000)
        const actorDrawEntry = actorWire.history.find((e) =>
          count ? e.text.includes('drew') : e.text.includes('The draw pile is empty'),
        )!
        if (count > 0) expect(actorDrawEntry.drawnCard).toBe(g.pile[0])
        else expect('drawnCard' in actorDrawEntry).toBe(false)
        expect(drawEntry.text.toLowerCase()).not.toContain('meld')
        if (isValid) {
          expect(room.replays?.[1]).toBeDefined()
          expect(drawEntry.replayTurn).toBe(1)
          expect(drawEntry.text).not.toContain('restored')
        } else {
          expect(room.replays).toBeUndefined()
          expect(room.replayDraft).toBeUndefined()
          expect(drawEntry.replayTurn).toBeUndefined()
          expect(drawEntry.text).toContain('starting board restored')
        }
        if (count <= 1) {
          expect(room.deadline).toBeNull()
          expect(next.placements.map((p) => p.rank)).toEqual([1, 1])
          expect(wire.history.at(-1)?.text).toBe('Game over')
        }
        assertConservation(next)
      },
    )
  }
}

it('pauses a disconnected draft with nobody online and returns the full hand on removal', () => {
  const { room, host, actor, act, g } = fixture(2)
  act(actor, { type: 'leave' }, 100)
  room.players[0].offline = 200
  expect(tick(room, 61000)).toBe(false)
  expect(room.game).toBe(g)
  room.players[0].offline = null
  expect(tick(room, 61000)).toBe(true)
  act(host, { type: 'remove', id: actor }, 62000)
  expect(room.game!.active).toBeNull()
  expect(room.game!.pile.toSorted()).toEqual([...g.hands[actor], ...g.pile].toSorted())
  expect(room.game!.hands).toEqual({ [host]: g.hands[host] })
  assertConservation(room.game!)
})
