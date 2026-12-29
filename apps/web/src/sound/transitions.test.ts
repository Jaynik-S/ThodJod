import type { RoomView } from '@thodjod/shared'
import { describe, expect, it } from 'vitest'
import { detectRoomSounds } from './transitions'

function makeRoom(
  overrides?: Omit<Partial<RoomView>, 'game'> & {
    game?: Partial<NonNullable<RoomView['game']>> | null
  },
): RoomView {
  const baseGame: NonNullable<RoomView['game']> = {
    board: [{ x: 100, y: 80, cards: [0, 1, 2] }],
    hand: [3, 4, 5, 6],
    active: 'p1',
    turn: 2,
    canUndo: false,
    dirty: false,
    valid: true,
    pileCount: 30,
    extensionsLeft: 3,
    deadline: 60_000,
    skipAt: null,
  }
  return {
    code: 'TEST1',
    version: 5,
    now: 10_000,
    me: 'p1',
    host: 'p1',
    locked: false,
    handSize: 16,
    timer: { seconds: 60, mode: 'grace' },
    players: [
      {
        id: 'p1',
        name: 'Alex',
        avatar: 'bear',
        color: '#efc68e',
        connected: true,
        count: 4,
        rank: null,
      },
      {
        id: 'p2',
        name: 'Maya',
        avatar: 'fox',
        color: '#eab2a2',
        connected: true,
        count: 5,
        rank: null,
      },
      {
        id: 'p3',
        name: 'Leo',
        avatar: 'owl',
        color: '#acc9e5',
        connected: true,
        count: 5,
        rank: null,
      },
    ],
    history: [],
    ...overrides,
    game: overrides?.game === null ? null : { ...baseGame, ...overrides?.game },
  }
}

describe('detectRoomSounds', () => {
  it('stays silent on initial load, room switch, or lobby snapshots', () => {
    const active = makeRoom()
    expect(detectRoomSounds(null, active)).toEqual([])
    expect(detectRoomSounds(active, null)).toEqual([])
    expect(detectRoomSounds(makeRoom({ code: 'AAAAA' }), active)).toEqual([])
    expect(detectRoomSounds(makeRoom({ game: null }), makeRoom({ game: null }))).toEqual([])
  })

  it('plays turn immediately when a game starts with us active', () => {
    const lobby = makeRoom({ version: 1, game: null })
    const started = makeRoom({ version: 2, game: { active: 'p1', turn: 1 } })
    expect(detectRoomSounds(lobby, started)).toEqual([{ id: 'turn', delayMs: 0 }])
  })

  it('distinguishes local 1-card play and 3-card meld', () => {
    const before = makeRoom({ version: 5, game: { active: 'p1', turn: 2 } })
    const afterSingle = makeRoom({
      version: 6,
      game: {
        active: 'p2',
        turn: 3,
        board: [{ x: 100, y: 80, cards: [0, 1, 2, 3] }],
      },
    })
    expect(detectRoomSounds(before, afterSingle)).toEqual([
      { id: 'single', delayMs: 0, gain: 1 },
    ])

    const afterTrio = makeRoom({
      version: 6,
      game: {
        active: 'p2',
        turn: 3,
        board: [
          { x: 100, y: 80, cards: [0, 1, 2] },
          { x: 220, y: 80, cards: [13, 14, 15] },
        ],
      },
    })
    expect(detectRoomSounds(before, afterTrio)).toEqual([{ id: 'trio', delayMs: 0, gain: 1 }])
  })

  it('staggers turn after an opponent play so chords do not collide', () => {
    const before = makeRoom({ version: 5, game: { active: 'p2', turn: 2 } })
    const afterTrio = makeRoom({
      version: 6,
      game: {
        active: 'p1',
        turn: 3,
        board: [
          { x: 100, y: 80, cards: [0, 1, 2] },
          { x: 220, y: 80, cards: [13, 14, 15] },
        ],
      },
    })
    expect(detectRoomSounds(before, afterTrio)).toEqual([
      { id: 'trio', delayMs: 0, gain: 0.75 },
      { id: 'turn', delayMs: 420 },
    ])
  })

  it('plays draw for local and opponent draws and staggers turn when passing to us', () => {
    const beforeMine = makeRoom({ version: 5, game: { active: 'p1', turn: 2, pileCount: 30 } })
    const afterMine = makeRoom({ version: 6, game: { active: 'p2', turn: 3, pileCount: 29 } })
    expect(detectRoomSounds(beforeMine, afterMine)).toEqual([{ id: 'draw', delayMs: 0, gain: 1 }])

    const beforeTheirs = makeRoom({ version: 5, game: { active: 'p2', turn: 2, pileCount: 30 } })
    const afterTheirs = makeRoom({ version: 6, game: { active: 'p1', turn: 3, pileCount: 29 } })
    expect(detectRoomSounds(beforeTheirs, afterTheirs)).toEqual([
      { id: 'draw', delayMs: 0, gain: 0.65 },
      { id: 'turn', delayMs: 300 },
    ])
  })

  it('plays quiet move for opponent board edits without double-firing on local board edits', () => {
    const localBefore = makeRoom({ version: 5, game: { active: 'p1', turn: 2 } })
    const localAfter = makeRoom({
      version: 6,
      game: { active: 'p1', turn: 2, board: [{ x: 160, y: 80, cards: [0, 1, 2] }] },
    })
    expect(detectRoomSounds(localBefore, localAfter)).toEqual([])

    const oppBefore = makeRoom({ version: 5, game: { active: 'p2', turn: 2 } })
    const oppAfter = makeRoom({
      version: 6,
      game: { active: 'p2', turn: 2, board: [{ x: 160, y: 80, cards: [0, 1, 2] }] },
    })
    expect(detectRoomSounds(oppBefore, oppAfter)).toEqual([
      { id: 'move', delayMs: 0, gain: 0.65 },
    ])
  })

  it('plays extend when local extensions decrease on the same turn', () => {
    const before = makeRoom({ version: 5, game: { active: 'p1', turn: 2, extensionsLeft: 3 } })
    const after = makeRoom({
      version: 6,
      game: { active: 'p1', turn: 2, extensionsLeft: 2, deadline: 120_000 },
    })
    expect(detectRoomSounds(before, after)).toEqual([{ id: 'extend', delayMs: 0 }])
  })

  it('sequences play, midgame finish, and next turn cleanly', () => {
    const before = makeRoom({ version: 5, game: { active: 'p2', turn: 2 } })
    const after = makeRoom({
      version: 6,
      players: before.players.map((p) => (p.id === 'p2' ? { ...p, count: 0, rank: 1 } : p)),
      game: {
        active: 'p1',
        turn: 3,
        board: [{ x: 100, y: 80, cards: [0, 1, 2, 3] }],
      },
    })
    expect(detectRoomSounds(before, after)).toEqual([
      { id: 'single', delayMs: 0, gain: 0.75 },
      { id: 'finish', delayMs: 320 },
      { id: 'turn', delayMs: 1000 },
    ])
  })

  it('plays end instead of finish when the game concludes', () => {
    const before = makeRoom({ version: 5, game: { active: 'p1', turn: 2 } })
    const afterWin = makeRoom({
      version: 6,
      players: before.players.map((p) => (p.id === 'p1' ? { ...p, count: 0, rank: 1 } : p)),
      game: {
        active: null,
        turn: 3,
        board: [{ x: 100, y: 80, cards: [0, 1, 2, 3] }],
      },
    })
    expect(detectRoomSounds(before, afterWin)).toEqual([
      { id: 'single', delayMs: 0, gain: 1 },
      { id: 'end', delayMs: 320 },
    ])

    const afterHostEnd = makeRoom({
      version: 6,
      game: { active: null, turn: 2 },
    })
    expect(detectRoomSounds(before, afterHostEnd)).toEqual([{ id: 'end', delayMs: 0 }])
  })
})
