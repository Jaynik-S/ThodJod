import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { commandSchema, type Action } from '@thodjod/shared'
import { execute, join, newRoom, view, type Room } from './room'

function send(room: Room, action: Action, at: number, actor = room.host) {
  execute(room, actor, commandSchema.parse({ id: randomUUID(), version: room.version, action }), at)
}

function makeStartedRoom(names: string[]) {
  const room = newRoom('SPEC1', 0)
  const seats = names.map((name) => join(room, name, 0).seat)
  send(room, { type: 'handSize', handSize: 3 }, 1)
  send(room, { type: 'start' }, 2)
  return { room, seats }
}

function finishActivePlayer(room: Room, at: number) {
  const active = room.game!.active!
  // Give the active player a clean 3-card run (Ace, 2, 3 of spades) not on the board.
  const used = new Set<number>([
    ...room.game!.board.flatMap((g) => g.cards),
    ...Object.entries(room.game!.hands)
      .filter(([id]) => id !== active)
      .flatMap(([, cards]) => cards),
  ])
  // Find three consecutive cards of the same suit in deck 0..155 not held by others or on board.
  let meld: number[] | null = null
  for (let deck = 0; deck < 3 && !meld; deck++) {
    for (let s = 0; s < 4 && !meld; s++) {
      for (let r = 0; r < 11 && !meld; r++) {
        const base = deck * 52 + s * 13 + r
        const trio = [base, base + 1, base + 2]
        if (trio.every((c) => !used.has(c))) meld = trio
      }
    }
  }
  if (!meld) throw new Error('Could not find free meld')
  room.game!.hands[active] = meld
  send(room, { type: 'meld', cards: meld }, at, active)
  return active
}

describe('view() spectatorHands privacy and serialization', () => {
  it('omits spectatorHands for active, waiting, and unknown viewers before anyone finishes', () => {
    const { room, seats } = makeStartedRoom(['Jay', 'Mira', 'Theo'])

    for (const seat of seats) {
      const v = view(room, seat.id, 10)
      expect(v.game?.spectatorHands).toBeUndefined()
      expect('spectatorHands' in (v.game ?? {})).toBe(false)
    }

    const unknown = view(room, 'unknown-viewer-id', 10)
    expect(unknown.game?.spectatorHands).toBeUndefined()
    expect('spectatorHands' in (unknown.game ?? {})).toBe(false)
  })

  it('serializes only unplaced remaining hands to a ranked finished seated viewer with empty hand', () => {
    const { room, seats } = makeStartedRoom(['Jay', 'Mira', 'Theo', 'Nina'])
    const firstFinisher = finishActivePlayer(room, 10)
    const remaining = seats.filter((s) => s.id !== firstFinisher)

    // Finished viewer sees all unplaced remaining players' hands, not their own.
    const finishedView = view(room, firstFinisher, 11)
    expect(finishedView.game?.hand).toEqual([])
    expect(finishedView.game?.active).not.toBeNull()
    expect(finishedView.game?.spectatorHands).toBeDefined()
    expect(Object.keys(finishedView.game!.spectatorHands!).sort()).toEqual(
      remaining.map((s) => s.id).sort(),
    )
    expect(finishedView.game!.spectatorHands![firstFinisher]).toBeUndefined()

    for (const seat of remaining) {
      expect(finishedView.game!.spectatorHands![seat.id]).toEqual(room.game!.hands[seat.id])
    }

    // Privacy: active and waiting unplaced players NEVER receive spectatorHands.
    for (const seat of remaining) {
      const otherView = view(room, seat.id, 11)
      expect(otherView.game?.spectatorHands).toBeUndefined()
      expect('spectatorHands' in (otherView.game ?? {})).toBe(false)
    }

    // Privacy: unknown/unseated ID NEVER receives spectatorHands even though g.hands[unknown] is absent.
    const unknownView = view(room, 'not-a-seat', 11)
    expect(unknownView.game?.spectatorHands).toBeUndefined()
    expect('spectatorHands' in (unknownView.game ?? {})).toBe(false)
  })

  it('preserves original game.hands data without mutating or aliasing arrays', () => {
    const { room, seats } = makeStartedRoom(['Jay', 'Mira', 'Theo'])
    const finisher = finishActivePlayer(room, 10)
    const target = seats.find((s) => s.id !== finisher)!
    const originalCopy = room.game!.hands[target.id]!.slice()

    const finishedView = view(room, finisher, 11)
    const spectated = finishedView.game!.spectatorHands![target.id]!
    expect(spectated).toEqual(originalCopy)
    expect(spectated).not.toBe(room.game!.hands[target.id])

    // Mutating the serialized view must not corrupt room.game.hands.
    spectated.push(999)
    spectated.reverse()
    expect(room.game!.hands[target.id]).toEqual(originalCopy)
  })

  it('excludes second finished player from spectatorHands and grants them spectator view too', () => {
    const { room, seats } = makeStartedRoom(['Jay', 'Mira', 'Theo', 'Nina'])
    const first = finishActivePlayer(room, 10)
    const second = finishActivePlayer(room, 20)
    const stillPlaying = seats.filter((s) => s.id !== first && s.id !== second)

    for (const finishedId of [first, second]) {
      const v = view(room, finishedId, 21)
      expect(v.game?.spectatorHands).toBeDefined()
      expect(Object.keys(v.game!.spectatorHands!).sort()).toEqual(
        stillPlaying.map((s) => s.id).sort(),
      )
      expect(v.game!.spectatorHands![first]).toBeUndefined()
      expect(v.game!.spectatorHands![second]).toBeUndefined()
    }
  })

  it('never leaks spectatorHands when viewer is placed but hand is non-empty or unseated', () => {
    const { room, seats } = makeStartedRoom(['Jay', 'Mira', 'Theo'])
    const finisher = finishActivePlayer(room, 10)

    // Corrupt/edge check: if viewer still has cards despite placement, refuse spectatorHands.
    room.game!.hands[finisher] = [0]
    expect(view(room, finisher, 11).game?.spectatorHands).toBeUndefined()

    // Restore empty hand, then remove seat from room.players: unseated viewer must not get spectatorHands.
    room.game!.hands[finisher] = []
    room.players = room.players.filter((p) => p.id !== finisher)
    expect(view(room, finisher, 12).game?.spectatorHands).toBeUndefined()
    expect(seats.length).toBe(3)
  })

  it('omits spectatorHands once the game is over (host end or natural completion)', () => {
    const { room } = makeStartedRoom(['Jay', 'Mira', 'Theo'])
    const finisher = finishActivePlayer(room, 10)

    expect(view(room, finisher, 11).game?.spectatorHands).toBeDefined()

    send(room, { type: 'end' }, 12)
    expect(room.game?.active).toBeNull()

    const afterEnd = view(room, finisher, 13)
    expect(afterEnd.game?.spectatorHands).toBeUndefined()
    expect('spectatorHands' in (afterEnd.game ?? {})).toBe(false)
  })

  it('omits removed disconnected players from spectatorHands while game continues', () => {
    const { room, seats } = makeStartedRoom(['Jay', 'Mira', 'Theo', 'Nina'])
    const finisher = finishActivePlayer(room, 10)
    const removable = seats.find((s) => s.id !== finisher && s.id !== room.host)!
    removable.offline = 11

    send(room, { type: 'remove', id: removable.id }, 12)
    expect(room.game?.active).not.toBeNull()

    const v = view(room, finisher, 13)
    expect(v.game?.spectatorHands).toBeDefined()
    expect(v.game!.spectatorHands![removable.id]).toBeUndefined()
    expect(Object.keys(v.game!.spectatorHands!).length).toBe(2)
  })
})
