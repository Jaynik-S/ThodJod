import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import type { Action } from '@thodjod/shared'
import { execute, join, newRoom, tick, view, type Room } from './room.js'
import { Tables, type Peer } from './tables.js'
import { recordTurn } from './replay.js'

function fixture() {
  const r = newRoom('STEPS', 0)
  const {
    seat: { id: a },
    token,
  } = join(r, 'Alex', 0)
  const b = join(r, 'Maya', 0).seat.id
  function act(action: Action) {
    execute(r, r.game?.active ?? a, { id: randomUUID(), version: r.version, action }, 1)
  }
  act({ type: 'start' })
  const g = r.game!
  g.active = a
  g.board = [{ x: 0, y: 0, cards: [0, 1, 2] }]
  g.turnStart = structuredClone(g.board)
  g.hands = { [a]: [3, 4], [b]: [5, 6] }
  g.pile = Array.from({ length: 149 }, (_, i) => i + 7)
  const move = (x: number) => act({ type: 'move', card: 0, to: null, index: 0, x, y: 0 })
  return { r, a, b, token, move, act }
}

it.each(['direct', 'undo', 'reset'] as const)('offers Locate alone for a %s placement', (path) => {
  const { r, a, b, move, act } = fixture()
  if (path !== 'direct') {
    move(80)
    act({ type: path })
  }
  act({ type: 'play', card: 3, to: 0, index: 3 })
  for (const player of [a, b]) {
    const entry = view(r, player, 2).history.at(-1)!
    expect(entry.cards).toEqual([3])
    expect(entry.groups).toEqual([[0, 1, 2, 3]])
    expect(entry.replayTurn).toBeUndefined()
  }
  expect(r.history.at(-1)?.replayTurn).toBe(1)
})

it('preserves accepted board edits across the undo window and restarts without broadcasting them', async () => {
  const { r, b, token, act, move } = fixture()
  move(350)
  act({ type: 'reset' })
  for (let i = 1; i <= 46; i++) move(i)
  move(46)
  act({ type: 'undo' })
  expect(() => act({ type: 'play', card: 4, to: 0, index: 3 })).toThrow()
  expect(r.game!.undo).toHaveLength(39)
  let saved = structuredClone(r)
  const db = {
    save: async (room: Room) => {
      saved = structuredClone(room)
    },
    load: async () => [structuredClone(saved)],
  }
  const peer: Peer = { live: () => true, state: () => {}, out: () => {} }
  async function resume() {
    const tables = new Tables(db, 86400000, () => 100)
    await tables.restore()
    await tables.enter(peer, { type: 'resume', code: r.code, token })
    return tables
  }
  const server = await resume()
  expect(server.replay(peer, 1)).toBeNull()
  await server.command(peer, {
    id: randomUUID(),
    version: saved.version,
    action: { type: 'play', card: 3, to: 0, index: 3 },
  })
  const restored = await resume()
  const before = structuredClone(saved)
  const replay = restored.replay(peer, 1)!
  expect(replay.start).toEqual(r.game!.turnStart)
  expect(replay.changes.map((c) => c.added[0][1].x)).toEqual([
    ...Array.from({ length: 45 }, (_, i) => i + 1),
    45,
  ])
  expect(replay.changes.at(-1)!.added[0][1]).toEqual(saved.game!.board[0])
  const publicView = view(saved, b, 100)
  expect(publicView.history.at(-1)).toMatchObject({ replayTurn: 1, cards: [3] })
  expect(JSON.stringify(publicView)).not.toMatch(/"changes"|"replays"|"replayDraft"/)
  expect(restored.replay({ ...peer }, 1)).toBeNull()
  expect(restored.replay(peer, 2)).toBeNull()
  expect(saved).toEqual(before)
  await restored.disconnect(peer)
  expect(restored.replay(peer, 1)).toBeNull()
})

it('archives only public rearrangements on manual draw and expires them with the log', () => {
  const { r, a, act, move } = fixture()
  move(55)
  act({ type: 'draw' })
  expect(r.history.at(-1)).toEqual({
    at: 1,
    text: 'Alex drew a card',
    replayTurn: 1,
    playerId: a,
    turn: 1,
    kind: 'draw',
  })
  expect(r.replays![1]).toEqual({
    start: [{ x: 0, y: 0, cards: [0, 1, 2] }],
    changes: [{ removed: [0], added: [[0, { x: 55, y: 0, cards: [0, 1, 2] }]] }],
  })
  expect(r.game!.hands[a]).toContain(7)
  act({ type: 'draw' })
  expect(r.history.at(-1)).not.toHaveProperty('replayTurn')
  for (let i = 0; i < 119; i++) act({ type: 'timer', timer: r.timer })
  expect(r.history).toHaveLength(120)
  expect(r.replays).toEqual({})
})

it('commits valid edits, discards rolled back invalid edits on timeout, and handles legacy mid-turn drafts', () => {
  const { r, b, move, act } = fixture()
  act({ type: 'timer', timer: { seconds: 5, mode: 'auto' } })
  move(101)
  tick(r, 5002)
  expect(r.replayDraft).toBeUndefined()
  expect(r.replays![1]).toEqual({
    start: [{ x: 0, y: 0, cards: [0, 1, 2] }],
    changes: [{ removed: [0], added: [[0, { x: 101, y: 0, cards: [0, 1, 2] }]] }],
  })
  expect(r.history.at(-1)).toMatchObject({
    text: 'Alex drew automatically',
    replayTurn: 1,
  })
  act({ type: 'move', card: 1, to: null, index: 0, x: 240, y: 0 })
  tick(r, 10004)
  expect(r.replayDraft).toBeUndefined()
  expect(r.replays![2]).toBeUndefined()
  expect(r.history.at(-1)).toEqual({
    at: 10004,
    playerId: b,
    turn: 2,
    kind: 'auto',
    text: 'Maya drew automatically — starting board restored',
  })
  move(102)
  delete r.replayDraft
  act({ type: 'draw' })
  expect(r.history.at(-1)).not.toHaveProperty('replayTurn')
})

it('records every changed stack in an atomic board transition, independent of action name', () => {
  const { r } = fixture()
  const g = r.game!
  g.board.push({ x: 120, y: 0, cards: [13, 14, 15] })
  g.turnStart = structuredClone(g.board)
  const board = g.board.map((group) => ({ ...group, y: 155 }))
  recordTurn(r, g, { ...g, board }, 'batch')
  expect(r.replayDraft?.changes).toEqual([
    {
      removed: [0, 1],
      added: [
        [0, board[0]],
        [1, board[1]],
      ],
    },
  ])
})
