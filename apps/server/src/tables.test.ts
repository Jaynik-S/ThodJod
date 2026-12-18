import { describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { Tables, type Peer } from './tables.js'
import { type Room, join, newRoom, execute, view } from './room.js'
import { commandSchema, type Action, type RoomView } from '@thodjod/shared'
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
    expect(who.room.game!.hand).toHaveLength(13)
    await tables.disconnect(viewer.peer)
    await resume(viewer)
    const wire = JSON.stringify(viewer.room)
    expect(wire).not.toMatch(/"hands"|"pile"|"digest"|"undo"|"turnStart"|"recent"/)
    expect(wire).not.toContain(saved().players[0].digest)
    expect(viewer.room.game!.hand).toHaveLength(12)
    expect(viewer.room.players.find((p) => p.id === who.room.me)!.count).toBe(13)
    expect(viewer.room.history.at(-1)!.text).toMatch(/^(Alex|Maya) drew a card$/)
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
    expect(saved().game!.pile).toHaveLength(130)
  })
  it.each(['display', 'warning', 'auto'] as const)(
    'enforces %s at the deadline before processing a pending draw',
    async (mode) => {
      const { tables, host, send, start, active, elapse } = await setup()
      await send(host, { type: 'timer', timer: { mode, seconds: 5 } })
      await start()
      const c = active(),
        action = cmd(c, { type: 'draw' })
      elapse(5000)
      if (mode === 'auto') await expect(tables.command(c.peer, action)).rejects.toThrow(/changed/)
      await tables.sweep()
      expect(host.room.game!.pileCount).toBe(mode === 'auto' ? 131 : 132)
    },
  )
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
    expect(c.room.game!.hand).toHaveLength(13)
    expect(saved().game!.pile).toHaveLength(131)
    expect(c.room.game!.deadline).toBe(11500)
  })
  it('uses disconnected grace then skips without drawing, transfers host and expires offline rooms', async () => {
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
    expect(other.room.game!.pileCount).toBe(previous)
    await resume(host)
    expect(host.room.game!.hand).toHaveLength(12)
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
    expect(host.room.game!.pileCount).toBe(144)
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
})
