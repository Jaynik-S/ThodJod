import { describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { Tables, type Peer } from './tables.js'
import { type Room, join, newRoom, execute, view } from './room.js'
import { commandSchema, type Action, type RoomView, type Timer } from '@thodjod/shared'
import { assertConservation } from '@thodjod/game-engine'

function client() {
  let state: RoomView
  const peer: Peer = {
    live: () => true,
    state: (v) => {
      state = v
    },
    out: () => {},
  }
  return {
    peer,
    get room() {
      return state
    },
  }
}
type Client = ReturnType<typeof client>
const cmd = (c: Client, action: Action) => ({ id: randomUUID(), version: c.room.version, action })
async function setup() {
  let timestamp = 1000
  const data = new Map<string, Room>()
  const db = {
    save: async (r: Room) => {
      if (r.players.length) data.set(r.code, structuredClone(r))
      else data.delete(r.code)
    },
    load: async () => structuredClone([...data.values()]),
  }
  const open = () => new Tables(db, 86400000, () => timestamp)
  const tables = open()
  const host = client(),
    other = client()
  const a = await tables.enter(host.peer, { type: 'create', name: 'Alex' })
  const b = await tables.enter(other.peer, { type: 'join', name: 'Maya', code: a.code })
  const send = (c: Client, action: Action) => tables.command(c.peer, cmd(c, action))
  const start = () => send(host, { type: 'start' })
  const active = () => (host.room.game!.active === host.room.me ? host : other)
  const resume = (c: Client, server = tables) =>
    server.enter(c.peer, { type: 'resume', code: a.code, token: (c === host ? a : b).token! })
  return {
    tables,
    host,
    other,
    send,
    start,
    active,
    resume,
    open,
    data,
    elapse: (ms: number) => {
      timestamp += ms
    },
    saved: () => data.get(a.code)!,
  }
}

describe('seat appearance', () => {
  it('validates partial updates and rejects empty, unknown and targeted changes', () => {
    const valid = (fields: object) =>
      commandSchema.safeParse({
        id: randomUUID(),
        version: 0,
        action: { type: 'appearance', ...fields },
      }).success
    expect(valid({ avatar: 'duck' })).toBe(true)
    expect(valid({ color: '#dfcd87' })).toBe(true)
    for (const fields of [
      {},
      { avatar: 'lion' },
      { color: '#abcdef' },
      { avatar: 'fox', id: randomUUID() },
    ])
      expect(valid(fields)).toBe(false)
  })
  it('assigns eight distinct pairs around custom choices', () => {
    const room = newRoom('CHIPS', 0)
    const { seat } = join(room, 'Alex', 0)
    execute(
      room,
      seat.id,
      {
        id: randomUUID(),
        version: 0,
        action: { type: 'appearance', avatar: 'cat', color: '#dfcd87' },
      },
      0,
    )
    for (let i = 1; i < 8; i++) join(room, String(i), 0)
    expect(new Set(room.players.map((p) => p.color)).size).toBe(8)
    expect(new Set(room.players.map((p) => p.avatar)).size).toBe(8)
  })
  it('broadcasts only the caller’s changes and refuses conflicts atomically or after start', async () => {
    const { host, other, send, start } = await setup()
    await send(other, { type: 'appearance', avatar: 'duck', color: '#dfcd87' })
    expect(host.room.players[1]).toMatchObject({ avatar: 'duck', color: '#dfcd87' })
    await expect(
      send(host, { type: 'appearance', avatar: 'cat', color: '#dfcd87' }),
    ).rejects.toThrow(/color/)
    await expect(send(host, { type: 'appearance', avatar: 'duck' })).rejects.toThrow(/critter/)
    expect(host.room.players[0]).toMatchObject({ avatar: 'fox', color: '#efc68e' })
    await start()
    await expect(send(other, { type: 'appearance', avatar: 'bear' })).rejects.toThrow(/lobby/)
  })
  it('fills missing avatars on restore without reclaiming existing selections', async () => {
    const { saved, open, host, resume } = await setup()
    Reflect.deleteProperty(saved().players[0]!, 'avatar')
    saved().players[1]!.avatar = 'fox'
    const server = open()
    await server.restore()
    await resume(host, server)
    expect(host.room.players.map((p) => p.avatar)).toEqual(['bear', 'fox'])
  })
})

describe('starting hands', () => {
  it('validates the setting at the wire and again at deal time after later joins', async () => {
    const { tables, host, other, start, send, saved, open, resume } = await setup()
    const size = (handSize: number) => ({ type: 'handSize', handSize }) as const
    expect(host.room.handSize).toBe(16)
    expect(commandSchema.safeParse(cmd(host, size(3))).success).toBe(true)
    for (const n of [2, 3.1, 31, NaN]) {
      expect(commandSchema.safeParse(cmd(host, size(n))).success).toBe(false)
      await expect(send(host, size(n))).rejects.toThrow(/cards/)
    }
    await expect(send(other, size(30))).rejects.toThrow(/host/)
    await send(host, size(30))
    for (const name of ['A', 'B', 'C', 'D']) {
      await tables.enter(client().peer, { type: 'join', name, code: host.room.code })
    }
    expect(other.room.handSize).toBe(30)
    expect(saved().players).toHaveLength(6)
    await expect(start()).rejects.toThrow(/25/)
    await expect(send(host, size(26))).rejects.toThrow(/25/)
    expect(saved().game).toBeNull()
    const next = open()
    await next.restore()
    await resume(host, next)
    expect(host.room.handSize).toBe(30)
    await next.command(host.peer, cmd(host, size(25)))
    await next.command(host.peer, cmd(host, { type: 'start' }))
    expect(host.room.game!.pileCount).toBe(6)
    expect(host.room.players.map((p) => p.count)).toEqual(Array(6).fill(25))
    await expect(next.command(host.peer, cmd(host, size(3)))).rejects.toThrow(/lobby/)
    assertConservation(saved().game!)
  })
  it.each([true, false])(
    'restores pre-setting rooms without redealing (started %s)',
    async (started) => {
      const { host, send, start, saved, open, resume } = await setup()
      if (started) {
        await send(host, { type: 'handSize', handSize: 12 })
        await start()
      }
      const before = saved().game
      Reflect.deleteProperty(saved(), 'handSize')
      const next = open()
      await next.restore()
      await resume(host, next)
      expect(host.room.handSize).toBe(started ? 12 : 16)
      expect(saved().game).toEqual(before)
    },
  )
})

describe('authoritative room commands', () => {
  it('authenticates seats and publishes only public metadata and the recipient hand', async () => {
    const { tables, host, other, start, send, active, resume, saved } = await setup()
    await expect(send(other, { type: 'start' })).rejects.toThrow(/host/)
    await expect(
      tables.enter(client().peer, { type: 'join', name: 'alex', code: host.room.code }),
    ).rejects.toThrow(/taken/)
    await send(host, { type: 'lock', locked: true })
    await expect(
      tables.enter(client().peer, { type: 'join', name: 'Sam', code: host.room.code }),
    ).rejects.toThrow(/closed/)
    await expect(
      tables.enter(client().peer, { type: 'resume', token: 'a'.repeat(64), code: host.room.code }),
    ).rejects.toThrow(/unavailable/)
    await start()
    const who = active(),
      viewer = who === host ? other : host
    await send(who, { type: 'draw' })
    expect(who.room.game!.hand).toHaveLength(17)
    await tables.disconnect(viewer.peer)
    await resume(viewer)
    const wire = JSON.stringify(viewer.room)
    expect(wire).not.toMatch(/"hands"|"pile"|"digest"|"undo"|"turnStart"|"recent"|"drawnCards?"/)
    expect(wire).not.toContain(saved().players[0].digest)
    expect(viewer.room.game!.hand).toHaveLength(16)
    expect(viewer.room.players.find((p) => p.id === who.room.me)!.count).toBe(17)
    expect(viewer.room.history.at(-1)!.text).toMatch(/^(Alex|Maya) drew a card$/)
    expect(viewer.room.history.at(-1)!.cards).toBeUndefined()
    expect(viewer.room.history.at(-1)!.groups).toBeUndefined()
    expect(viewer.room.history.at(-1)!.drawnCard).toBeUndefined()
    expect(who.room.history.at(-1)!.drawnCard).toBe(who.room.game!.hand.at(-1))
    expect(
      commandSchema.safeParse({ ...cmd(viewer, { type: 'draw' }), actor: who.room.me }).success,
    ).toBe(false)
  })
  it('serializes concurrent, duplicate and stale attempts even across a full rotation', async () => {
    const { tables, host, start, active, send, saved } = await setup()
    await start()
    const who = active(),
      draw = cmd(who, { type: 'draw' })
    const results = await Promise.allSettled(
      [draw, draw, { ...draw, id: randomUUID() }].map((c) => tables.command(who.peer, c)),
    )
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'rejected'])
    await send(active(), { type: 'draw' })
    await expect(tables.command(who.peer, { ...draw, version: host.room.version })).rejects.toThrow(
      /already/,
    )
    await expect(tables.command(who.peer, { ...draw, id: randomUUID() })).rejects.toThrow(/changed/)
    expect(saved().game!.pile).toHaveLength(122)
  })
  it.each(['grace', 'auto'] as const)(
    'enforces %s at the deadline before processing a pending draw',
    async (mode) => {
      const { tables, host, send, start, active, elapse } = await setup()
      await send(host, { type: 'timer', timer: { mode, seconds: 5 } })
      await start()
      const c = active(),
        action = cmd(c, { type: 'draw' })
      elapse(5000)
      if (mode === 'auto') {
        await expect(tables.command(c.peer, action)).rejects.toThrow(/changed/)
        await tables.sweep()
        expect(host.room.game!.pileCount).toBe(123)
      } else {
        await tables.sweep()
        expect(host.room.game!.pileCount).toBe(124)
        await tables.command(c.peer, action)
        expect(host.room.game!.pileCount).toBe(123)
      }
    },
  )
  it('auto draws once at expiry and rolls back uncommitted board edits', async () => {
    const { open, host, other, send, start, elapse, resume, data, saved } = await setup()
    await start()
    const stored = data.get(host.room.code)!
    const g = stored.game!
    g.board = [{ x: 100, y: 80, cards: [0, 1, 2, 3] }]
    g.turnStart = structuredClone(g.board)
    for (const id of Object.keys(g.hands)) g.hands[id] = g.hands[id].filter((n) => n > 3)
    const used = new Set([0, 1, 2, 3, ...Object.values(g.hands).flat()])
    g.pile = Array.from({ length: 156 }, (_, i) => i).filter((n) => !used.has(n))

    const server = open()
    await server.restore()
    await resume(host, server)
    await resume(other, server)

    const sendOn = (c: Client, action: Action) => server.command(c.peer, cmd(c, action))
    const activeOn = () => (host.room.game!.active === host.room.me ? host : other)

    await sendOn(host, { type: 'timer', timer: { mode: 'auto', seconds: 5 } })
    const c = activeOn()
    const handBefore = c.room.game!.hand.length
    const pileBefore = host.room.game!.pileCount

    // Split the meld so the board is dirty and invalid
    await sendOn(c, { type: 'move', card: 2, to: null, index: 0, x: 300, y: 80 })
    expect(c.room.game!.dirty).toBe(true)
    expect(c.room.game!.board).toHaveLength(2)

    elapse(4999)
    await server.sweep()
    expect(host.room.game!.active).toBe(c.room.me)
    expect(c.room.game!.dirty).toBe(true)

    elapse(1)
    const staleDraw = cmd(c, { type: 'draw' })
    const [raceRes] = await Promise.allSettled([server.command(c.peer, staleDraw), server.sweep()])
    expect(raceRes.status).toBe('rejected')
    await server.sweep()

    expect(c.room.game!.hand).toHaveLength(handBefore + 1)
    expect(host.room.game!.pileCount).toBe(pileBefore - 1)
    expect(host.room.game!.board).toEqual([{ x: 100, y: 80, cards: [0, 1, 2, 3] }])
    expect(host.room.game!.dirty).toBe(false)
    expect(host.room.game!.active).not.toBe(c.room.me)
    const lastLog = host.room.history.at(-1)!
    expect(lastLog.text).toMatch(/drew automatically — starting board restored$/)
    expect(lastLog.cards).toBeUndefined()
    expect(lastLog.groups).toBeUndefined()
    assertConservation(saved().game!)
  })
  it('allows host-only skip on active Grace after deadline only, rolling back and drawing once', async () => {
    const { open, host, other, send, start, elapse, resume, data, saved } = await setup()
    // Invalid in lobby
    await send(host, { type: 'timer', timer: { mode: 'grace', seconds: 5 } })
    await expect(send(host, { type: 'skip' })).rejects.toThrow(/active/)

    await start()
    const stored = data.get(host.room.code)!
    const g = stored.game!
    g.board = [{ x: 100, y: 80, cards: [0, 1, 2, 3] }]
    g.turnStart = structuredClone(g.board)
    for (const id of Object.keys(g.hands)) g.hands[id] = g.hands[id].filter((n) => n > 3)
    const used = new Set([0, 1, 2, 3, ...Object.values(g.hands).flat()])
    g.pile = Array.from({ length: 156 }, (_, i) => i).filter((n) => !used.has(n))

    const server = open()
    await server.restore()
    await resume(host, server)
    await resume(other, server)

    const sendOn = (c: Client, action: Action) => server.command(c.peer, cmd(c, action))
    const activeOn = () => (host.room.game!.active === host.room.me ? host : other)

    // Invalid in off mode
    await sendOn(host, { type: 'timer', timer: { mode: 'off', seconds: 5 } })
    elapse(10000)
    await expect(sendOn(host, { type: 'skip' })).rejects.toThrow(/grace/)

    // Invalid in auto mode (before deadline)
    await sendOn(host, { type: 'timer', timer: { mode: 'auto', seconds: 5 } })
    elapse(4999)
    await expect(sendOn(host, { type: 'skip' })).rejects.toThrow(/grace/)

    // Enable Grace mode
    await sendOn(host, { type: 'timer', timer: { mode: 'grace', seconds: 5 } })
    const skippedPlayer = activeOn()
    const nextPlayer = skippedPlayer === host ? other : host
    const handBefore = skippedPlayer.room.game!.hand
    const pileBefore = host.room.game!.pileCount

    // Active player makes uncommitted board edits
    await sendOn(skippedPlayer, { type: 'move', card: 2, to: null, index: 0, x: 300, y: 80 })
    expect(host.room.game!.dirty).toBe(true)

    // 1ms before deadline: host skip rejected, non-host rejected
    elapse(4999)
    await expect(sendOn(host, { type: 'skip' })).rejects.toThrow(/expired/)
    await expect(sendOn(other, { type: 'skip' })).rejects.toThrow(/host/)

    // Exact deadline: sweep does nothing; non-host still rejected; host skip succeeds
    elapse(1)
    await server.sweep()
    expect(host.room.game!.active).toBe(skippedPlayer.room.me)
    await expect(sendOn(other, { type: 'skip' })).rejects.toThrow(/host/)

    await sendOn(host, { type: 'skip' })
    expect(host.room.game!.active).toBe(nextPlayer.room.me)
    expect(skippedPlayer.room.game!.hand).toEqual([...handBefore, g.pile[0]])
    expect(host.room.game!.pileCount).toBe(pileBefore - 1)
    expect(saved().draws?.[skippedPlayer.room.me]).toEqual([
      { turn: g.turn, hand: handBefore, board: g.turnStart, auto: true },
    ])
    expect(host.room.game!.board).toEqual([{ x: 100, y: 80, cards: [0, 1, 2, 3] }])
    expect(host.room.game!.dirty).toBe(false)
    expect(host.room.history.at(-1)!.text).toMatch(
      /was skipped and drew a card — starting board restored$/,
    )
    assertConservation(saved().game!)

    // Fresh deadline on next turn: immediate skip is rejected
    await expect(sendOn(host, { type: 'skip' })).rejects.toThrow(/expired/)

    // Invalid after game over
    const ended = data.get(host.room.code)!
    ended.game!.active = null
    const server2 = open()
    await server2.restore()
    await resume(host, server2)
    elapse(10000)
    await expect(server2.command(host.peer, cmd(host, { type: 'skip' }))).rejects.toThrow(/active/)
  })
  it('preserves an overtime winning play ahead of a stale Grace skip', async () => {
    const { open, host, other, send, start, saved, elapse, resume } = await setup()
    await send(host, { type: 'timer', timer: { mode: 'grace', seconds: 5 } })
    await start()
    const g = saved().game!
    const actor = other.room.me
    g.active = actor
    g.board = [{ x: 50, y: 80, cards: [0, 1, 2] }]
    g.turnStart = structuredClone(g.board)
    g.hands = { [actor]: [3], [host.room.me]: [4, 5] }
    g.pile = Array.from({ length: 150 }, (_, i) => i + 6)
    const next = open()
    await next.restore()
    await resume(host, next)
    await resume(other, next)
    elapse(5100)
    const results = await Promise.allSettled([
      next.command(other.peer, cmd(other, { type: 'play', card: 3, to: 0, index: 3 })),
      next.command(host.peer, cmd(host, { type: 'skip' })),
    ])
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected'])
    const ended = saved().game!
    expect(ended.active).toBeNull()
    expect(ended.placements[0]).toEqual({ id: actor, rank: 1 })
    expect(ended.board[0].cards).toEqual([0, 1, 2, 3])
    expect(ended.pile).toEqual(g.pile)
    expect(saved().draws).toEqual({})
    assertConservation(ended)
  })
  it('serializes concurrent Grace skip against active turn draw and duplicate skip', async () => {
    const { tables, host, other, send, start, active, elapse, saved } = await setup()
    await send(host, { type: 'timer', timer: { mode: 'grace', seconds: 5 } })
    await start()
    if (active() !== other) await send(host, { type: 'draw' })
    const turnBefore = host.room.game!.turn
    const before = saved().game!
    elapse(5000)

    const hostSkip = cmd(host, { type: 'skip' })
    const otherDraw = cmd(other, { type: 'draw' })
    const results = await Promise.allSettled([
      tables.command(host.peer, hostSkip),
      tables.command(other.peer, otherDraw),
      tables.command(host.peer, { ...hostSkip, id: randomUUID() }),
    ])
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'rejected'])
    expect(saved().game!.pile).toEqual(before.pile.slice(1))
    expect(other.room.game!.hand).toEqual([...before.hands[other.room.me], before.pile[0]])
    expect(saved().draws?.[other.room.me]).toEqual([
      { turn: turnBefore, auto: true, hand: before.hands[other.room.me], board: [] },
    ])
    expect(host.room.game!.turn).toBe(turnBefore + 1)
    assertConservation(saved().game!)
  })
  it('preserves Grace overtime across restart without auto-drawing and allows host skip after resume', async () => {
    const { open, host, other, send, start, active, elapse, resume, saved } = await setup()
    await send(host, { type: 'timer', timer: { mode: 'grace', seconds: 5 } })
    await start()
    const stalled = active()
    const expectedDeadline = host.room.game!.deadline!
    const pileBefore = host.room.game!.pileCount
    elapse(5500)

    const next = open()
    await next.restore()
    await resume(host, next)
    await resume(other, next)

    expect(host.room.game!.active).toBe(stalled.room.me)
    expect(host.room.game!.deadline).toBe(expectedDeadline)
    expect(host.room.game!.pileCount).toBe(pileBefore)

    await next.command(host.peer, cmd(host, { type: 'skip' }))
    expect(host.room.game!.active).not.toBe(stalled.room.me)
    expect(host.room.game!.pileCount).toBe(pileBefore - 1)
    expect(host.room.game!.deadline).toBe(expectedDeadline + 500 + 5000)
    assertConservation(saved().game!)
  })
  it.each(['display', 'warning'] as const)(
    'normalizes persisted legacy %s timer mode to grace on restore',
    async (legacyMode) => {
      const { open, host, other, start, active, elapse, resume, data, saved } = await setup()
      await start()
      const stalled = active()
      const stored = data.get(host.room.code)!
      stored.timer = { seconds: 15, mode: legacyMode } as unknown as Timer
      stored.deadline = stored.game!.startedAt + 15000
      const pileBefore = stored.game!.pile.length

      elapse(16000)
      const next = open()
      await next.restore()

      expect(saved().timer).toEqual({ seconds: 15, mode: 'grace' })
      expect(saved().game!.pile).toHaveLength(pileBefore)
      expect(saved().game!.active).toBe(stalled.room.me)

      await resume(host, next)
      await resume(other, next)
      expect(host.room.timer).toEqual({ seconds: 15, mode: 'grace' })

      await next.command(host.peer, cmd(host, { type: 'skip' }))
      expect(host.room.game!.active).not.toBe(stalled.room.me)
      expect(host.room.game!.pileCount).toBe(pileBefore - 1)
    },
  )
  it.each(['grace', 'auto'] as const)(
    'keeps disconnected-seat 60s skip policy separate from %s turn timing',
    async (mode) => {
      const { tables, host, other, send, start, active, elapse, saved, resume } = await setup()
      await send(host, { type: 'timer', timer: { mode, seconds: 5 } })
      await start()
      if (active() !== other) await send(host, { type: 'draw' })
      const pileBefore = host.room.game!.pileCount
      const turnBefore = host.room.game!.turn

      await tables.disconnect(other.peer)
      // At turn timer expiry (5s), disconnected seat must not auto-draw or auto-skip
      elapse(5000)
      await tables.sweep()
      expect(host.room.game!.active).toBe(other.room.me)
      expect(host.room.game!.turn).toBe(turnBefore)
      expect(host.room.game!.pileCount).toBe(pileBefore)

      // 1ms before 60s disconnect skip
      elapse(54999)
      await tables.sweep()
      expect(host.room.game!.active).toBe(other.room.me)

      // A simultaneous reconnect must see the forced draw exactly once.
      const before = saved().game!
      elapse(1)
      await Promise.all([tables.sweep(), resume(other)])
      expect(host.room.game!.active).toBe(host.room.me)
      expect(host.room.game!.pileCount).toBe(pileBefore - 1)
      expect(other.room.game!.hand).toEqual([...before.hands[other.room.me], before.pile[0]])
      expect(saved().draws?.[other.room.me]).toEqual([
        { turn: turnBefore, auto: true, hand: before.hands[other.room.me], board: [] },
      ])
      assertConservation(saved().game!)
    },
  )
  it('restores an overdue disconnect exactly once across repeated restarts', async () => {
    const { tables, open, host, other, start, send, active, saved, elapse, resume } = await setup()
    await start()
    if (active() !== other) await send(host, { type: 'draw' })
    await tables.disconnect(other.peer)
    const before = saved().game!
    elapse(60_000)
    await open().restore()
    const next = open()
    await next.restore()
    await resume(other, next)
    await resume(host, next)
    await next.sweep()
    expect(other.room.game!.hand).toEqual([...before.hands[other.room.me], before.pile[0]])
    expect(saved().game!.pile).toEqual(before.pile.slice(1))
    expect(saved().game!.turn).toBe(before.turn + 1)
    expect(saved().draws?.[other.room.me]).toHaveLength(1)
    assertConservation(saved().game!)
  })
  it('persists exact seat, hand and deadlines and auto draws once on late restart', async () => {
    const { open, host, send, start, elapse, resume, active, saved } = await setup()
    await send(host, { type: 'timer', timer: { mode: 'auto', seconds: 5 } })
    await start()
    const c = active(),
      hand = c.room.game!.hand
    elapse(5500)
    const next = open()
    await next.restore()
    await resume(c, next)
    expect(c.room.game!.hand).toEqual(expect.arrayContaining(hand))
    expect(c.room.game!.hand).toHaveLength(17)
    expect(saved().game!.pile).toHaveLength(123)
    expect(c.room.game!.deadline).toBe(11500)
  })
  it('uses disconnected grace then draws once, transfers host and expires offline rooms', async () => {
    const { tables, host, other, start, send, active, elapse, data, resume } = await setup()
    await start()
    if (active() !== host) await send(other, { type: 'draw' })
    const previous = host.room.game!.pileCount
    await tables.disconnect(host.peer)
    elapse(59999)
    await tables.sweep()
    expect(other.room.host).toBe(host.room.me)
    elapse(1)
    await tables.sweep()
    expect(other.room.host).toBe(other.room.me)
    expect(other.room.game!.active).toBe(other.room.me)
    expect(other.room.game!.pileCount).toBe(previous - 1)
    await resume(host)
    expect(host.room.game!.hand).toHaveLength(17)
    await tables.disconnect(host.peer)
    await tables.disconnect(other.peer)
    elapse(86400001)
    await tables.sweep()
    expect(data.size).toBe(0)
  })
  it('removes only offline seats, returns their cards, and closes the final rotation', async () => {
    const { tables, host, other, start, send, saved } = await setup()
    await start()
    const remove: Action = { type: 'remove', id: other.room.me }
    await expect(send(host, remove)).rejects.toThrow()
    await tables.disconnect(other.peer)
    await send(host, remove)
    expect(host.room.game!.active).toBeNull()
    expect(host.room.game!.pileCount).toBe(140)
    assertConservation(saved().game!)
  })
  it('requires a finisher for early end and keeps final rankings', () => {
    const r = newRoom('ABCDE', 0)
    const ids = ['Alex', 'Maya', 'Sam'].map((name) => join(r, name, 0).seat.id)
    const act = (actor: string, action: Action) =>
      execute(r, actor, { id: randomUUID(), version: r.version, action }, 1)
    act(ids[0], { type: 'start' })
    expect(() => act(ids[0], { type: 'end' })).toThrow()
    const g = r.game!,
      first = g.active!
    g.hands[first] = [0, 1, 2]
    for (const id of ids.filter((id) => id !== first))
      g.hands[id] = g.hands[id].filter((n) => n > 2)
    g.pile = Array.from({ length: 156 }, (_, i) => i).filter(
      (n) => !Object.values(g.hands).flat().includes(n),
    )
    act(first, { type: 'meld', cards: [0, 1, 2] })
    act(ids[0], { type: 'end' })
    expect(view(r, first, 1).players.find((p) => p.id === first)!.rank).toBe(1)
    expect(r.game!.placements).toHaveLength(3)
  })
  it('logs playedEntry with exact card IDs and groups before placements and keeps draws private', () => {
    const r = newRoom('HIST1', 0)
    const ids = ['Alex', 'Maya', 'Sam'].map((name) => join(r, name, 0).seat.id)
    const act = (actor: string, action: Action) =>
      execute(r, actor, { id: randomUUID(), version: r.version, action }, 1)
    act(ids[0], { type: 'start' })
    const g = r.game!
    const first = g.active!
    const firstIdx = g.order.indexOf(first)
    const second = g.order[(firstIdx + 1) % g.order.length]!
    const third = g.order[(firstIdx + 2) % g.order.length]!

    // First player empties hand with a 3-card meld [2, 0, 1] -> should log playedEntry BEFORE placement
    g.hands[first] = [2, 0, 1]
    g.hands[second] = [3, 13, 14]
    g.hands[third] = [26, 27, 28]
    const used = new Set([...g.hands[first], ...g.hands[second], ...g.hands[third]])
    g.pile = Array.from({ length: 156 }, (_, i) => i).filter((n) => !used.has(n))

    const historyLenBefore = r.history.length
    expect(() => act(first, { type: 'meld', cards: [0, 1, 13] })).toThrow(/valid set/)
    expect(r.history).toHaveLength(historyLenBefore)

    act(first, { type: 'meld', cards: [2, 0, 1] })
    const meldEntry = r.history.at(-2)!
    const placementEntry = r.history.at(-1)!
    expect(meldEntry.cards).toEqual([0, 1, 2])
    expect(meldEntry.groups).toEqual([[0, 1, 2]])
    expect(placementEntry.text).toMatch(/placed #1$/)

    // Second player plays single card 3 onto [0, 1, 2] -> exact ID and updated group
    act(second, { type: 'play', card: 3, to: 0, index: 3 })
    const playEntry = r.history.at(-1)!
    expect(playEntry.cards).toEqual([3])
    expect(playEntry.groups).toEqual([[0, 1, 2, 3]])

    // Third player draws -> kept private (no cards or groups on public log, drawnCard only for third)
    const expectedDrawn = r.game!.pile[0]
    act(third, { type: 'draw' })
    const drawEntry = r.history.at(-1)!
    expect(drawEntry.text).toMatch(/drew a card$/)
    expect(drawEntry.cards).toBeUndefined()
    expect(drawEntry.groups).toBeUndefined()
    expect(drawEntry.drawnCard).toBeUndefined()

    // Only the drawer sees drawnCard in their RoomView; opponents, spectators, and unseated viewers never do.
    expect(view(r, third, 2).history.at(-1)!.drawnCard).toBe(expectedDrawn)
    expect('drawnCard' in view(r, first, 2).history.at(-1)!).toBe(false) // finished spectator
    expect('drawnCard' in view(r, second, 2).history.at(-1)!).toBe(false) // active opponent
    expect('drawnCard' in view(r, 'unknown-viewer', 2).history.at(-1)!).toBe(false)

    // Even after game over, opponents' drawn cards remain hidden.
    act(ids[0], { type: 'end' })
    const thirdDraw = (viewerId: string) =>
      view(r, viewerId, 3).history.find((e) => e.kind === 'draw' && e.playerId === third)!
    expect(thirdDraw(third).drawnCard).toBe(expectedDrawn)
    expect('drawnCard' in thirdDraw(first)).toBe(false)
    expect('drawnCard' in thirdDraw(second)).toBe(false)
  })
  it('persists per-player drawn cards across restore and evicts them when history rolls over', async () => {
    const { host, other, start, send, active, open, resume, saved } = await setup()
    await start()
    const first = active(),
      second = first === host ? other : host
    const firstCard = saved().game!.pile[0]
    await send(first, { type: 'draw' })
    const secondCard = saved().game!.pile[0]
    await send(second, { type: 'draw' })

    const restored = open()
    await restored.restore()
    await resume(host, restored)
    await resume(other, restored)

    const drawsOf = (viewer: Client) => viewer.room.history.filter((e) => e.kind === 'draw')
    expect(drawsOf(first).map((e) => e.drawnCard)).toEqual([firstCard, undefined])
    expect(drawsOf(second).map((e) => e.drawnCard)).toEqual([undefined, secondCard])
    expect('drawnCard' in drawsOf(first)[1]!).toBe(false)
    expect('drawnCard' in drawsOf(second)[0]!).toBe(false)

    // Evict the oldest draw entries past the 120-entry cap and confirm drawnCards cleans up.
    const r = saved()
    for (let i = 0; i < 120; i++) {
      execute(
        r,
        host.room.me,
        { id: randomUUID(), version: r.version, action: { type: 'timer', timer: r.timer } },
        10_000 + i,
      )
    }
    expect(r.history).toHaveLength(120)
    expect(r.drawnCards).toBeUndefined()
  })
})

describe('private draw archive', () => {
  it('marks partial history in old rooms and includes the last card drawn before game over', async () => {
    const { host, other, start, open, resume, saved } = await setup()
    await start()
    const room = saved()
    delete room.draws
    delete room.reviewFrom
    const g = room.game!
    g.active = host.room.me
    g.turn = 42
    g.hands[other.room.me].push(...g.pile.splice(1))
    const next = open()
    await next.restore()
    await resume(host, next)
    await resume(other, next)
    await next.command(host.peer, cmd(host, { type: 'draw' }))
    expect(host.room.game!.active).toBeNull()
    expect(next.review(other.peer, host.room.me)).toEqual({
      from: 42,
      draws: [{ turn: 42, hand: g.hands[host.room.me], board: [], auto: false }],
    })
  })
  it('records pre-draw hands and the turn-start layout across drafts, timeouts and restart', async () => {
    const { host, other, start, open, resume, saved } = await setup()
    await start()
    const room = saved(),
      g = room.game!
    const a = host.room.me,
      b = other.room.me
    g.active = a
    g.board = [{ x: 210, y: 10, cards: [0, 1, 2] }]
    g.turnStart = structuredClone(g.board)
    g.hands = { [a]: [3, 4], [b]: [6, 7] }
    g.pile = [5, ...Array.from({ length: 148 }, (_, i) => i + 8)]
    room.timer = { mode: 'auto', seconds: 5 }
    room.deadline = 6000
    const server = open()
    await server.restore()
    await resume(host, server)
    await resume(other, server)
    const send = (c: Client, action: Action) => server.command(c.peer, cmd(c, action))
    expect(() => server.review(host.peer, a)).toThrow()
    await send(host, { type: 'move', card: 0, to: null, index: 0, x: 555, y: 123 })
    await send(host, { type: 'draw' })
    expect(saved().draws![a]).toEqual([{ turn: 1, hand: [3, 4], auto: false, board: g.turnStart }])
    expect(host.room.game!.board[0].x).toBe(555)
    expect(host.room).not.toHaveProperty('draws')
    expect(() => server.review(other.peer, a)).toThrow()
    const next = open()
    saved().deadline = 999
    await next.restore()
    await resume(host, next)
    await resume(other, next)
    expect(saved().draws![b][0]).toMatchObject({ turn: 2, auto: true, hand: [6, 7] })
    await next.command(host.peer, cmd(host, { type: 'meld', cards: [3, 4, 5] }))
    expect(next.review(other.peer, a).draws[0].board).toEqual(g.turnStart)
    expect(next.review(host.peer, b).draws[0].auto).toBe(true)
    await next.disconnect(host.peer)
    expect(() => next.review(host.peer, a)).toThrow()
  })
  it('requires both seats to have gone out while play continues', async () => {
    const { host, other, tables, start, open, resume, saved } = await setup()
    for (const name of ['Leo', 'Sam'])
      await tables.enter(client().peer, { type: 'join', code: host.room.code, name })
    await start()
    const room = saved(),
      g = room.game!
    const [a, b, c, d] = g.order
    g.active = a
    g.hands = { [a]: [0, 1, 2], [b]: [3, 4, 5], [c]: [6], [d]: [7] }
    g.pile = Array.from({ length: 148 }, (_, i) => i + 8)
    const next = open()
    await next.restore()
    await resume(host, next)
    await resume(other, next)
    await next.command(host.peer, cmd(host, { type: 'meld', cards: [0, 1, 2] }))
    expect(next.review(host.peer, a).draws).toEqual([])
    expect(() => next.review(host.peer, b)).toThrow()
    expect(() => next.review(other.peer, a)).toThrow()
    expect(() => next.review(client().peer, a)).toThrow()
    await next.command(other.peer, cmd(other, { type: 'meld', cards: [3, 4, 5] }))
    expect(next.review(other.peer, a).draws).toEqual([])
    expect(next.review(host.peer, b).draws).toEqual([])
    expect(() => next.review(host.peer, c)).toThrow()
    await next.command(host.peer, cmd(host, { type: 'end' }))
    expect(next.review(host.peer, c).draws).toEqual([])
    expect(() => next.review(host.peer, 'unknown')).toThrow()
  })
})
