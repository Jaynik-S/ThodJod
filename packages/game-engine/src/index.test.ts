import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { rank, suit, type GameAction, type Group } from '@thodjod/shared'
import {
  apply,
  assertConservation,
  autoDraw,
  endGame,
  isMeld,
  removePlayer,
  skip,
  startGame,
  validBoard,
  type Game,
} from './index.js'
import { groupHeight } from './placement.js'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  GROUP_WIDTH,
  MAX_X,
  MAX_Y,
  TOTAL_CARDS,
  UNDO_LIMIT,
} from './types.js'

/** Build a deterministic card ID for deck (0..2), suit (0=S,1=H,2=C,3=D), rank (1..13). */
function card(r: number, s: number, deck = 0): number {
  return deck * 52 + s * 13 + (r - 1)
}

/** Build a valid, fully conserved custom Game for targeted scenario tests. */
function makeGame(opts: {
  order: string[]
  active?: string | null
  board?: Group[]
  hands: Record<string, number[]>
  placements?: { id: string; rank: number }[]
  turn?: number
  startedAt?: number
  pileLimit?: number
}): Game {
  const board = (opts.board ?? []).map((g) => ({ x: g.x, y: g.y, cards: g.cards.slice() }))
  const hands: Record<string, number[]> = {}
  const used = new Set<number>()

  for (const g of board) {
    for (const c of g.cards) used.add(c)
  }
  for (const [id, cards] of Object.entries(opts.hands)) {
    hands[id] = cards.slice()
    for (const c of cards) used.add(c)
  }

  const remaining: number[] = []
  for (let c = 0; c < TOTAL_CARDS; c++) {
    if (!used.has(c)) remaining.push(c)
  }

  let pile = remaining
  if (opts.pileLimit !== undefined && remaining.length > opts.pileLimit) {
    const excess = remaining.slice(opts.pileLimit)
    pile = remaining.slice(0, opts.pileLimit)
    // Put excess cards into the last non-active player's hand (or first player) to maintain conservation.
    const dumpTarget = opts.order[opts.order.length - 1]!
    hands[dumpTarget] = [...hands[dumpTarget]!, ...excess]
  }

  const game: Game = {
    board,
    hands,
    pile,
    active: opts.active === undefined ? (opts.order[0] ?? null) : opts.active,
    turn: opts.turn ?? 1,
    startedAt: opts.startedAt ?? 1000,
    placements: (opts.placements ?? []).map((p) => ({ ...p })),
    undo: [],
    order: opts.order.slice(),
    turnStart: board.map((g) => ({ x: g.x, y: g.y, cards: g.cards.slice() })),
  }
  assertConservation(game)
  return game
}

function boxesOverlap(a: Group, b: Group): boolean {
  const ha = groupHeight(a.cards.length)
  const hb = groupHeight(b.cards.length)
  return a.x < b.x + GROUP_WIDTH && a.x + GROUP_WIDTH > b.x && a.y < b.y + hb && a.y + ha > b.y
}

describe('isMeld & validBoard', () => {
  it('accepts valid 3- and 4-card sets across decks in any suit order', () => {
    expect(isMeld([card(7, 0, 0), card(7, 1, 1), card(7, 3, 2)])).toBe(true)
    expect(isMeld([card(1, 3, 0), card(1, 1, 0), card(1, 2, 1), card(1, 0, 2)])).toBe(true)
  })

  it('rejects invalid sets (duplicate suit, wrong length, mixed ranks)', () => {
    expect(isMeld([card(7, 0, 0), card(7, 0, 1), card(7, 1, 0)])).toBe(false)
    expect(isMeld([card(7, 0), card(7, 1)])).toBe(false)
    expect(isMeld([card(7, 0), card(7, 1), card(7, 2), card(7, 3), card(7, 0, 1)])).toBe(false)
    expect(isMeld([card(7, 0), card(8, 1), card(7, 2)])).toBe(false)
  })

  it('accepts ascending consecutive runs with Ace low or Ace high', () => {
    expect(isMeld([card(1, 0), card(2, 0), card(3, 0)])).toBe(true)
    expect(isMeld([card(12, 1), card(13, 1), card(1, 1)])).toBe(true)
    expect(isMeld([card(1, 2, 0), card(2, 2, 1), card(3, 2, 2), card(4, 2, 0)])).toBe(true)
    // Full 13-card runs: A..K and 2..A
    expect(isMeld(Array.from({ length: 13 }, (_, i) => card(i + 1, 0)))).toBe(true)
    expect(isMeld([...Array.from({ length: 12 }, (_, i) => card(i + 2, 3)), card(1, 3)])).toBe(true)
  })

  it('rejects KA2 wrap-around, double-Ace 14-card runs, descending, unsorted, and invalid IDs', () => {
    expect(isMeld([card(13, 0), card(1, 0), card(2, 0)])).toBe(false)
    expect(isMeld([card(12, 0), card(13, 0), card(1, 0), card(2, 0)])).toBe(false)
    expect(
      isMeld([
        card(1, 0, 0),
        ...Array.from({ length: 12 }, (_, i) => card(i + 2, 0, 0)),
        card(1, 0, 1),
      ]),
    ).toBe(false)
    expect(isMeld([card(3, 0), card(2, 0), card(1, 0)])).toBe(false)
    expect(isMeld([card(1, 0), card(3, 0), card(2, 0)])).toBe(false)
    expect(isMeld([card(1, 0), card(12, 0), card(13, 0)])).toBe(false)
    expect(isMeld([card(5, 0), card(5, 0), card(5, 0)])).toBe(false)
    expect(isMeld([-1, 0, 1])).toBe(false)
    expect(isMeld([154, 155, 156])).toBe(false)
    expect(isMeld([0.5, 1, 2])).toBe(false)
    expect(isMeld([])).toBe(false)
  })

  it('validBoard validates empty boards, multiple melds, and rejects cross-group duplicates', () => {
    expect(validBoard([])).toBe(true)
    const g1: Group = { x: 15, y: 12, cards: [card(1, 0), card(2, 0), card(3, 0)] }
    const g2: Group = { x: 105, y: 12, cards: [card(12, 1), card(13, 1), card(1, 1)] }
    expect(validBoard([g1, g2])).toBe(true)
    expect(validBoard([g1, { x: 200, y: 12, cards: [card(1, 0), card(1, 1), card(1, 2)] }])).toBe(
      false,
    )
    expect(validBoard([g1, { x: 200, y: 12, cards: [card(4, 0), card(5, 0)] }])).toBe(false)
  })
})

describe('startGame & conservation', () => {
  it('validates player count and unique IDs', () => {
    expect(() => startGame(['a'], 1, 100)).toThrow()
    expect(() => startGame(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'], 1, 100)).toThrow()
    expect(() => startGame(['a', 'a'], 1, 100)).toThrow()
    expect(() => startGame(['a', ''], 1, 100)).toThrow()
    expect(() => startGame(['a', 'b'], Number.NaN, 100)).toThrow()
    expect(() => startGame(['a', 'b'], 1, Number.POSITIVE_INFINITY)).toThrow()
  })

  it('deals 16 cards each deterministically with random first player and full conservation', () => {
    const ids = ['p1', 'p2', 'p3', 'p4']
    const g1 = startGame(ids, 42, 5000)
    const g2 = startGame(ids, 42, 5000)

    expect(g1).toEqual(g2)
    expect(g1.board).toEqual([])
    expect(g1.undo).toEqual([])
    expect(g1.placements).toEqual([])
    expect(g1.turn).toBe(1)
    expect(g1.startedAt).toBe(5000)
    expect(ids).toContain(g1.active)
    for (const id of ids) {
      expect(g1.hands[id]).toHaveLength(16)
    }
    expect(g1.pile).toHaveLength(TOTAL_CARDS - ids.length * 16)
    assertConservation(g1)

    // Random first player varies across seeds
    const firsts = new Set<string | null>()
    for (let s = 1; s <= 40; s++) {
      firsts.add(startGame(ids, s, 100).active)
    }
    expect(firsts.size).toBe(ids.length)
  })

  it('assertConservation rejects missing, duplicate, or out-of-range cards', () => {
    const g = startGame(['a', 'b'], 7, 100)
    expect(() => assertConservation({ ...g, pile: g.pile.slice(1) })).toThrow()
    expect(() =>
      assertConservation({ ...g, pile: [...g.pile.slice(1), g.hands['a']![0]!] }),
    ).toThrow()
    expect(() => assertConservation({ ...g, pile: [...g.pile.slice(1), 156] })).toThrow()
    expect(() => assertConservation({ ...g, pile: [...g.pile.slice(1), -1] })).toThrow()
  })
})

describe('mandatory split/join/reset/duplicate-3 play workflow & singletons', () => {
  it('splits A2345 spades at 3, joins, resets with coords, splits again, plays duplicate hand 3 onto A2, and advances once', () => {
    const aS = card(1, 0, 0)
    const twoS = card(2, 0, 0)
    const threeS = card(3, 0, 0)
    const fourS = card(4, 0, 0)
    const fiveS = card(5, 0, 0)
    const dupThreeS = card(3, 0, 1) // Distinct card ID for 3 of spades from deck 1

    const initial = makeGame({
      order: ['alice', 'bob'],
      board: [{ x: 100, y: 80, cards: [aS, twoS, threeS, fourS, fiveS] }],
      hands: {
        alice: [dupThreeS, card(9, 1, 0)],
        bob: [card(10, 2, 0), card(11, 2, 0)],
      },
      turn: 3,
      startedAt: 1000,
    })

    // 1. Split A2345 spades at 3
    const split1 = apply(
      initial,
      'alice',
      { type: 'move', card: threeS, to: null, index: 0, x: 260, y: 120 },
      1100,
    )
    expect(split1.board).toEqual([
      { x: 100, y: 80, cards: [aS, twoS] },
      { x: 260, y: 120, cards: [threeS, fourS, fiveS] },
    ])
    expect(validBoard(split1.board)).toBe(false)
    expect(split1.turn).toBe(3)
    expect(split1.active).toBe('alice')
    expect(split1.startedAt).toBe(1000)
    assertConservation(split1)

    // Manual draw while board is invalid restores turn start, draws one, and advances
    const invalidDrawn = apply(split1, 'alice', { type: 'draw' }, 1150)
    expect(invalidDrawn.board).toEqual(initial.board)
    expect(invalidDrawn.turnStart).toEqual(initial.board)
    expect(invalidDrawn.undo).toEqual([])
    expect(invalidDrawn.hands['alice']).toEqual([...initial.hands['alice']!, initial.pile[0]!])
    expect(invalidDrawn.pile).toEqual(initial.pile.slice(1))
    expect(invalidDrawn.turn).toBe(4)
    expect(invalidDrawn.active).toBe('bob')
    assertConservation(invalidDrawn)

    // 2. Join [3,4,5] back onto [A,2]
    const joined = apply(
      split1,
      'alice',
      { type: 'move', card: threeS, to: aS, index: 2, x: 0, y: 0 },
      1200,
    )
    expect(joined.board).toEqual([{ x: 100, y: 80, cards: [aS, twoS, threeS, fourS, fiveS] }])
    expect(validBoard(joined.board)).toBe(true)
    expect(joined.turn).toBe(3)
    expect(joined.active).toBe('alice')
    assertConservation(joined)

    // Move entire group to different coords, then reset restores exact turn start incl coords
    const movedCoords = apply(
      joined,
      'alice',
      { type: 'move', card: aS, to: null, index: 0, x: 500, y: 240 },
      1250,
    )
    expect(movedCoords.board[0]!.x).toBe(500)
    expect(movedCoords.board[0]!.y).toBe(240)

    // 3. Reset restores exact turn start including coordinates and clears undo
    const resetState = apply(movedCoords, 'alice', { type: 'reset' }, 1300)
    expect(resetState.board).toEqual([{ x: 100, y: 80, cards: [aS, twoS, threeS, fourS, fiveS] }])
    expect(resetState.undo).toEqual([])
    expect(resetState.turn).toBe(3)
    expect(resetState.active).toBe('alice')
    assertConservation(resetState)

    // 4. Split A2345 at 3 again
    const split2 = apply(
      resetState,
      'alice',
      { type: 'move', card: threeS, to: null, index: 0, x: 260, y: 120 },
      1400,
    )
    expect(split2.board).toEqual([
      { x: 100, y: 80, cards: [aS, twoS] },
      { x: 260, y: 120, cards: [threeS, fourS, fiveS] },
    ])

    // 5. Play duplicate hand 3 onto A2 producing A23 + 345 with distinct IDs and advance ONCE
    const committed = apply(
      split2,
      'alice',
      { type: 'play', card: dupThreeS, to: aS, index: 2 },
      1500,
    )
    expect(committed.board).toEqual([
      { x: 100, y: 80, cards: [aS, twoS, dupThreeS] },
      { x: 260, y: 120, cards: [threeS, fourS, fiveS] },
    ])
    expect(dupThreeS).not.toBe(threeS)
    expect(rank(dupThreeS)).toBe(3)
    expect(suit(dupThreeS)).toBe(0)
    expect(rank(threeS)).toBe(3)
    expect(suit(threeS)).toBe(0)
    expect(validBoard(committed.board)).toBe(true)
    expect(committed.hands['alice']).toEqual([card(9, 1, 0)])
    expect(committed.turn).toBe(4) // Advanced exactly once from 3 -> 4
    expect(committed.active).toBe('bob')
    expect(committed.startedAt).toBe(1500)
    expect(committed.undo).toEqual([])
    assertConservation(committed)

    // Immutability check: initial state untouched
    expect(initial.board).toEqual([{ x: 100, y: 80, cards: [aS, twoS, threeS, fourS, fiveS] }])
    expect(initial.hands['alice']).toEqual([dupThreeS, card(9, 1, 0)])
  })

  it('handles singleton intermediate groups, undo cap of 40, and full reset past 40 moves', () => {
    const c1 = card(1, 0)
    const c2 = card(2, 0)
    const c3 = card(3, 0)
    const c4 = card(4, 0)
    const g0 = makeGame({
      order: ['alice', 'bob'],
      board: [{ x: 40, y: 50, cards: [c1, c2, c3, c4] }],
      hands: { alice: [card(5, 0), card(9, 1)], bob: [card(10, 2)] },
    })

    // Split off singleton [4S]
    const g1 = apply(
      g0,
      'alice',
      { type: 'move', card: c4, to: null, index: 0, x: 200, y: 50 },
      1010,
    )
    expect(g1.board).toEqual([
      { x: 40, y: 50, cards: [c1, c2, c3] },
      { x: 200, y: 50, cards: [c4] },
    ])
    expect(validBoard(g1.board)).toBe(false)
    // Playing 5S onto singleton [4S] only makes length 2 -> rejected
    expect(() =>
      apply(g1, 'alice', { type: 'play', card: card(5, 0), to: c4, index: 1 }, 1020),
    ).toThrow()

    // Merge singleton [4S] back onto [A,2,3] -> singleton group removed
    const g2 = apply(g1, 'alice', { type: 'move', card: c4, to: c1, index: 3, x: 0, y: 0 }, 1030)
    expect(g2.board).toEqual([{ x: 40, y: 50, cards: [c1, c2, c3, c4] }])
    expect(validBoard(g2.board)).toBe(true)

    // Undo restores singleton split, then restores original
    const u1 = apply(g2, 'alice', { type: 'undo' }, 1040)
    expect(u1.board).toEqual(g1.board)
    const u2 = apply(u1, 'alice', { type: 'undo' }, 1050)
    expect(u2.board).toEqual(g0.board)
    expect(u2.undo).toEqual([])
    expect(() => apply(u2, 'alice', { type: 'undo' }, 1060)).toThrow()

    // Push 45 moves -> undo capped at 40, reset still restores original (40, 50)
    let cur = g0
    for (let i = 1; i <= 45; i++) {
      cur = apply(
        cur,
        'alice',
        { type: 'move', card: c1, to: null, index: 0, x: 40 + i * 10, y: 50 },
        1100 + i,
      )
    }
    expect(cur.undo).toHaveLength(UNDO_LIMIT)
    expect(cur.board[0]!.x).toBe(490)

    let undone = cur
    for (let i = 0; i < UNDO_LIMIT; i++) {
      undone = apply(undone, 'alice', { type: 'undo' }, 2000 + i)
    }
    expect(undone.undo).toHaveLength(0)
    expect(undone.board[0]!.x).toBe(90) // State after move 5
    expect(() => apply(undone, 'alice', { type: 'undo' }, 2100)).toThrow()

    const restored = apply(cur, 'alice', { type: 'reset' }, 2200)
    expect(restored.board).toEqual([{ x: 40, y: 50, cards: [c1, c2, c3, c4] }])
    expect(restored.undo).toEqual([])
    assertConservation(restored)
  })
})

describe('rejection & turn enforcement', () => {
  it('rejects non-active players, bad indices, missing cards, invalid melds, and actions after game end', () => {
    const g = makeGame({
      order: ['alice', 'bob'],
      board: [{ x: 20, y: 20, cards: [card(1, 0), card(2, 0), card(3, 0)] }],
      hands: {
        alice: [card(13, 0), card(1, 0, 1), card(2, 0, 1), card(4, 0)],
        bob: [card(5, 1), card(6, 1), card(7, 1)],
      },
    })

    // Non-active player rejected
    expect(() => apply(g, 'bob', { type: 'draw' }, 1010)).toThrow('Not your turn')
    expect(() =>
      apply(g, 'bob', { type: 'meld', cards: [card(5, 1), card(6, 1), card(7, 1)] }, 1010),
    ).toThrow('Not your turn')

    // Invalid move targets/coords/indices
    expect(() =>
      apply(g, 'alice', { type: 'move', card: card(9, 3), to: null, index: 0, x: 20, y: 20 }, 1010),
    ).toThrow()
    expect(() =>
      apply(
        g,
        'alice',
        { type: 'move', card: card(1, 0), to: null, index: 0, x: MAX_X + 1, y: 20 },
        1010,
      ),
    ).toThrow()
    expect(() =>
      apply(
        g,
        'alice',
        { type: 'move', card: card(1, 0), to: null, index: 0, x: 20, y: MAX_Y + 1 },
        1010,
      ),
    ).toThrow()
    expect(() =>
      apply(
        g,
        'alice',
        { type: 'move', card: card(1, 0), to: card(1, 0), index: 0, x: 0, y: 0 },
        1010,
      ),
    ).toThrow()

    // Invalid play: wrong index breaks ascending order
    expect(() =>
      apply(g, 'alice', { type: 'play', card: card(4, 0), to: card(1, 0), index: 0 }, 1010),
    ).toThrow()
    // Invalid play: card not in hand
    expect(() =>
      apply(g, 'alice', { type: 'play', card: card(5, 1), to: card(1, 0), index: 3 }, 1010),
    ).toThrow()
    // Invalid meld: K-A-2
    expect(() =>
      apply(g, 'alice', { type: 'meld', cards: [card(13, 0), card(1, 0, 1), card(2, 0, 1)] }, 1010),
    ).toThrow()
    // Invalid meld: wrong card count
    expect(() =>
      apply(g, 'alice', { type: 'meld', cards: [card(13, 0), card(4, 0)] }, 1010),
    ).toThrow()

    // Valid play on turn 1 advances to bob
    const g2 = apply(g, 'alice', { type: 'play', card: card(4, 0), to: card(1, 0), index: 3 }, 1050)
    expect(g2.active).toBe('bob')
    expect(g2.turn).toBe(2)

    // Bob empties hand via meld -> alice auto last place -> game ended
    const ended = apply(
      g2,
      'bob',
      { type: 'meld', cards: [card(7, 1), card(5, 1), card(6, 1)] },
      1100,
    )
    expect(ended.active).toBeNull()
    expect(ended.placements).toEqual([
      { id: 'bob', rank: 1 },
      { id: 'alice', rank: 2 },
    ])
    // Sorted meld check
    expect(ended.board[1]!.cards).toEqual([card(5, 1), card(6, 1), card(7, 1)])

    // Ended game rejects all operations
    expect(() => apply(ended, 'alice', { type: 'draw' }, 1200)).toThrow()
    expect(() => skip(ended, 1200)).toThrow()
    expect(() => autoDraw(ended, 1200)).toThrow()
    expect(() => removePlayer(ended, 'alice', 1, 1200)).toThrow()
    expect(() => endGame(ended)).toThrow()
  })

  it('sorts Q-K-A and sets properly when melding from unordered hand cards', () => {
    const qH = card(12, 1)
    const kH = card(13, 1)
    const aH = card(1, 1)
    const s7 = card(7, 0)
    const h7 = card(7, 1)
    const d7 = card(7, 3)

    const g = makeGame({
      order: ['alice', 'bob'],
      hands: {
        alice: [aH, kH, qH, card(2, 2)],
        bob: [d7, s7, h7, card(3, 2)],
      },
    })

    const g1 = apply(g, 'alice', { type: 'meld', cards: [aH, kH, qH] }, 1100)
    expect(g1.board[0]!.cards).toEqual([qH, kH, aH])
    expect(validBoard(g1.board)).toBe(true)

    const g2 = apply(g1, 'bob', { type: 'meld', cards: [d7, s7, h7] }, 1200)
    expect(g2.board[1]!.cards).toEqual([s7, h7, d7])
    expect(validBoard(g2.board)).toBe(true)
    assertConservation(g2)
  })
})

describe('20+ stacks auto-placement and overflow below y=500', () => {
  it('places 25+ melds cleanly without overlap and stays within board bounds', () => {
    // Build 26 distinct 3-card runs across the 3 decks (78 cards total)
    const melds: number[][] = []
    for (let deck = 0; deck < 3; deck++) {
      for (let s = 0; s < 4; s++) {
        for (const startRank of [1, 4, 7]) {
          if (melds.length < 26) {
            melds.push([
              card(startRank, s, deck),
              card(startRank + 1, s, deck),
              card(startRank + 2, s, deck),
            ])
          }
        }
      }
    }

    const aliceCards = melds.filter((_, i) => i % 2 === 0).flat()
    const bobCards = melds.filter((_, i) => i % 2 === 1).flat()
    // Keep 1 extra card each so neither finishes during the 26 melds
    const extraA = card(13, 0, 0)
    const extraB = card(13, 1, 0)

    let g = makeGame({
      order: ['alice', 'bob'],
      hands: {
        alice: [...aliceCards, extraA],
        bob: [...bobCards, extraB],
      },
    })

    for (let i = 0; i < melds.length; i++) {
      const actor = i % 2 === 0 ? 'alice' : 'bob'
      g = apply(g, actor, { type: 'meld', cards: melds[i]! }, 2000 + i * 10)
      assertConservation(g)
    }

    expect(g.board).toHaveLength(26)
    expect(validBoard(g.board)).toBe(true)

    for (let i = 0; i < g.board.length; i++) {
      const a = g.board[i]!
      expect(a.x).toBeGreaterThanOrEqual(0)
      expect(a.x + GROUP_WIDTH).toBeLessThanOrEqual(BOARD_WIDTH)
      expect(a.y).toBeGreaterThanOrEqual(0)
      expect(a.y + groupHeight(a.cards.length)).toBeLessThanOrEqual(BOARD_HEIGHT)

      for (let j = i + 1; j < g.board.length; j++) {
        expect(boxesOverlap(a, g.board[j]!)).toBe(false)
      }
    }
  })

  it('allows vertical overflow below y=500 when nominal board has no 70x148 opening', () => {
    // Place 10 tall 9-card runs (height = 94 + 8*27 = 310) at y = 120 (spanning y = 120..430)
    // and x = 65, 200, 335, ..., 1280. Every horizontal gap is 65px (< 70px), top gap is 120px
    // (< 148px), and bottom gap inside y=500 is 70px (< 148px), so no 70x148 meld fits inside 500.
    const existing: Group[] = []
    let deck = 0
    let s = 0
    for (let col = 0; col < 10; col++) {
      const cards = Array.from({ length: 9 }, (_, r) => card(r + 1, s, deck))
      existing.push({ x: 65 + col * 135, y: 120, cards })
      s++
      if (s === 4) {
        s = 0
        deck++
      }
    }

    const newMeld = [card(10, 3, 2), card(11, 3, 2), card(12, 3, 2)]
    const g = makeGame({
      order: ['alice', 'bob'],
      board: existing,
      hands: {
        alice: [...newMeld, card(13, 3, 2)],
        bob: [card(13, 3, 1)],
      },
    })
    expect(validBoard(g.board)).toBe(true)

    const next = apply(g, 'alice', { type: 'meld', cards: newMeld }, 3000)
    const placed = next.board[next.board.length - 1]!
    expect(placed.cards).toEqual(newMeld)
    expect(placed.x).toBeGreaterThanOrEqual(0)
    expect(placed.x).toBeLessThanOrEqual(MAX_X)
    expect(placed.y).toBeGreaterThanOrEqual(0)
    expect(placed.y).toBeLessThanOrEqual(MAX_Y)
    // Must overflow below nominal height 500 because no 70x148 space fits above y=500
    expect(placed.y + groupHeight(placed.cards.length)).toBeGreaterThan(BOARD_HEIGHT)
    for (let i = 0; i < next.board.length - 1; i++) {
      expect(boxesOverlap(placed, next.board[i]!)).toBe(false)
    }
    assertConservation(next)
  })
})

describe('exhaustion, placements, ties, and host endGame', () => {
  it('ends immediately on draw exhaustion, preserves placements, and ranks rest by fewest cards with ties', () => {
    // 4 players: p1 already finished (rank 1). Remaining: p2 (2 cards), p3 (3 cards), p4 (5 cards).
    // Pile has 1 card left. p2 draws it -> p2 now has 3 cards, tying p3 (3 cards)!
    const g = makeGame({
      order: ['p2', 'p3', 'p4'],
      active: 'p2',
      placements: [{ id: 'p1', rank: 1 }],
      hands: {
        p1: [],
        p2: [card(1, 0), card(2, 0)],
        p3: [card(3, 0), card(4, 0), card(5, 0)],
        p4: [card(6, 0), card(7, 0), card(8, 0), card(9, 0), card(10, 0)],
      },
      pileLimit: 1,
      turn: 10,
      startedAt: 5000,
    })
    expect(g.pile).toHaveLength(1)

    const ended = apply(g, 'p2', { type: 'draw' }, 5500)
    expect(ended.active).toBeNull()
    expect(ended.pile).toHaveLength(0)
    expect(ended.hands['p2']).toHaveLength(3)
    expect(ended.turn).toBe(11)
    expect(ended.startedAt).toBe(5500)
    expect(ended.placements).toEqual([
      { id: 'p1', rank: 1 },
      { id: 'p2', rank: 2 },
      { id: 'p3', rank: 2 },
      { id: 'p4', rank: 4 },
    ])
    assertConservation(ended)
  })

  it('host endGame requires at least one finisher, rolls back dirty draft, and ranks rest with ties', () => {
    const noFinisher = startGame(['p1', 'p2', 'p3'], 99, 1000)
    expect(() => endGame(noFinisher)).toThrow()

    const g = makeGame({
      order: ['p2', 'p3', 'p4'],
      active: 'p2',
      placements: [{ id: 'p1', rank: 1 }],
      board: [{ x: 30, y: 30, cards: [card(1, 0), card(2, 0), card(3, 0), card(4, 0)] }],
      hands: {
        p1: [],
        p2: [card(5, 1), card(6, 1)],
        p3: [card(7, 1), card(8, 1)],
        p4: [card(9, 1)],
      },
    })

    // p2 makes an invalid draft split before host ends the game
    const dirty = apply(
      g,
      'p2',
      { type: 'move', card: card(4, 0), to: null, index: 0, x: 200, y: 30 },
      1100,
    )
    expect(validBoard(dirty.board)).toBe(false)

    const ended = endGame(dirty)
    expect(ended.active).toBeNull()
    expect(validBoard(ended.board)).toBe(true)
    expect(ended.board).toEqual(g.board)
    expect(ended.undo).toEqual([])
    expect(ended.placements).toEqual([
      { id: 'p1', rank: 1 },
      { id: 'p4', rank: 2 },
      { id: 'p2', rank: 3 },
      { id: 'p3', rank: 3 },
    ])
    assertConservation(ended)
  })

  it('records rank and removes finisher from rotation, auto-placing last remaining player', () => {
    const g = makeGame({
      order: ['p1', 'p2', 'p3'],
      active: 'p1',
      board: [{ x: 20, y: 20, cards: [card(1, 0), card(2, 0), card(3, 0)] }],
      hands: {
        p1: [card(4, 0)],
        p2: [card(5, 0)],
        p3: [card(6, 0), card(7, 0)],
      },
    })

    // p1 empties hand -> rank 1, leaves rotation, p2 becomes active
    const g1 = apply(g, 'p1', { type: 'play', card: card(4, 0), to: card(1, 0), index: 3 }, 1100)
    expect(g1.active).toBe('p2')
    expect(g1.placements).toEqual([{ id: 'p1', rank: 1 }])
    expect(g1.hands['p1']).toEqual([])

    // p2 empties hand -> rank 2, only p3 left -> p3 auto rank 3, game ends
    const g2 = apply(g1, 'p2', { type: 'play', card: card(5, 0), to: card(1, 0), index: 4 }, 1200)
    expect(g2.active).toBeNull()
    expect(g2.placements).toEqual([
      { id: 'p1', rank: 1 },
      { id: 'p2', rank: 2 },
      { id: 'p3', rank: 3 },
    ])
    assertConservation(g2)
  })
})

describe('timer helpers: skip and autoDraw', () => {
  it('skip rolls back dirty draft including coords and advances turn', () => {
    const g = makeGame({
      order: ['p1', 'p2', 'p3'],
      active: 'p1',
      board: [{ x: 50, y: 60, cards: [card(1, 0), card(2, 0), card(3, 0), card(4, 0)] }],
      hands: { p1: [card(5, 1)], p2: [card(6, 1)], p3: [card(7, 1)] },
      turn: 4,
      startedAt: 1000,
    })

    const dirty = apply(
      g,
      'p1',
      { type: 'move', card: card(3, 0), to: null, index: 0, x: 300, y: 150 },
      1100,
    )
    expect(validBoard(dirty.board)).toBe(false)

    const skipped = skip(dirty, 2000)
    expect(skipped.board).toEqual(g.board)
    expect(skipped.undo).toEqual([])
    expect(skipped.active).toBe('p2')
    expect(skipped.turn).toBe(5)
    expect(skipped.startedAt).toBe(2000)
    expect(skipped.hands['p1']).toEqual([...g.hands['p1'], g.pile[0]])
    expect(skipped.pile).toEqual(g.pile.slice(1))
    assertConservation(skipped)
  })

  it('autoDraw restores dirty invalid draft, draws a card, and handles draw exhaustion', () => {
    const g = makeGame({
      order: ['p1', 'p2'],
      active: 'p1',
      board: [{ x: 50, y: 60, cards: [card(1, 0), card(2, 0), card(3, 0), card(4, 0)] }],
      hands: { p1: [card(5, 1)], p2: [card(6, 1), card(7, 1)] },
      pileLimit: 2,
      turn: 2,
      startedAt: 1000,
    })

    const dirty = apply(
      g,
      'p1',
      { type: 'move', card: card(4, 0), to: null, index: 0, x: 300, y: 150 },
      1100,
    )
    const afterAuto = autoDraw(dirty, 2000)
    expect(afterAuto.board).toEqual(g.board)
    expect(afterAuto.undo).toEqual([])
    expect(afterAuto.hands['p1']).toHaveLength(2)
    expect(afterAuto.pile).toHaveLength(1)
    expect(afterAuto.active).toBe('p2')
    expect(afterAuto.turn).toBe(3)
    expect(afterAuto.startedAt).toBe(2000)
    assertConservation(afterAuto)

    // Second autoDraw takes the last card -> immediate exhaustion!
    const exhausted = autoDraw(afterAuto, 3000)
    expect(exhausted.active).toBeNull()
    expect(exhausted.pile).toHaveLength(0)
    expect(exhausted.placements[0]!.id).toBe('p1')
    expect(exhausted.placements[0]!.rank).toBe(1)
    assertConservation(exhausted)
  })

  it.each([
    {
      name: 'manual draw',
      run: (g: Game, now: number) => apply(g, g.active!, { type: 'draw' }, now),
    },
    { name: 'grace host skip', run: (g: Game, now: number) => skip(g, now) },
    { name: 'no-grace autoDraw', run: (g: Game, now: number) => autoDraw(g, now) },
  ])('$name commits valid boards, restores invalid boards, and handles exhaustion', ({ run }) => {
    for (const validity of ['valid', 'invalid'] as const) {
      for (const pileLimit of [0, 1, 2]) {
        const g = makeGame({
          order: ['p1', 'p2'],
          active: 'p1',
          board: [{ x: 50, y: 60, cards: [1, 2, 3, 4, 5, 6].map((rank) => card(rank, 0)) }],
          hands: { p1: [card(5, 1)], p2: [card(6, 1), card(7, 1)] },
          pileLimit,
          turn: 2,
          startedAt: 1000,
        })
        // Split the run into two trios or leave a pair behind.
        const splitCard = card(validity === 'valid' ? 4 : 3, 0)
        const edited = apply(
          g,
          'p1',
          { type: 'move', card: splitCard, to: null, index: 0, x: 220, y: 90 },
          1100,
        )
        expect(edited.board).toHaveLength(2)
        expect(validBoard(edited.board)).toBe(validity === 'valid')

        const next = run(edited, 2000)
        const expectedBoard = validity === 'valid' ? edited.board : g.turnStart
        expect(next.board).toEqual(expectedBoard)
        expect(next.turnStart).toEqual(expectedBoard)
        expect(validBoard(next.board)).toBe(true)
        expect(next.undo).toEqual([])
        expect(next.turn).toBe(3)
        expect(next.startedAt).toBe(2000)
        expect(next.hands['p1']).toEqual([...g.hands['p1']!, ...g.pile.slice(0, 1)])
        expect(next.pile).toEqual(g.pile.slice(1))
        if (pileLimit <= 1) {
          expect(next.active).toBeNull()
          expect(next.order).toEqual([])
          expect(next.placements).toEqual([
            { id: 'p1', rank: 1 },
            { id: 'p2', rank: 2 },
          ])
        } else {
          expect(next.active).toBe('p2')
        }
        assertConservation(next)
      }
    }
  })
})

describe('removePlayer', () => {
  it('shuffles removed non-active player hand back into pile while preserving active draft', () => {
    const g = makeGame({
      order: ['p1', 'p2', 'p3'],
      active: 'p1',
      board: [{ x: 50, y: 50, cards: [card(1, 0), card(2, 0), card(3, 0), card(4, 0)] }],
      hands: {
        p1: [card(5, 1)],
        p2: [card(6, 1), card(7, 1)],
        p3: [card(8, 1), card(9, 1), card(10, 1)],
      },
      turn: 5,
      startedAt: 1000,
    })

    const dirty = apply(
      g,
      'p1',
      { type: 'move', card: card(4, 0), to: null, index: 0, x: 250, y: 50 },
      1100,
    )
    const p3Cards = g.hands['p3']!
    const next = removePlayer(dirty, 'p3', 77, 1200)

    expect(next.active).toBe('p1')
    expect(next.turn).toBe(5)
    expect(next.startedAt).toBe(1000)
    expect(next.board).toEqual(dirty.board)
    expect(next.undo).toEqual(dirty.undo)
    expect('p3' in next.hands).toBe(false)
    for (const c of p3Cards) {
      expect(next.pile).toContain(c)
    }
    expect(next.pile).toHaveLength(g.pile.length + p3Cards.length)
    assertConservation(next)

    // Deterministic given same seed
    expect(removePlayer(dirty, 'p3', 77, 1200)).toEqual(next)
  })

  it('rolls back draft and skips when removing the active player', () => {
    const g = makeGame({
      order: ['p1', 'p2', 'p3'],
      active: 'p1',
      board: [{ x: 50, y: 50, cards: [card(1, 0), card(2, 0), card(3, 0), card(4, 0)] }],
      hands: {
        p1: [card(5, 1), card(6, 1)],
        p2: [card(7, 1)],
        p3: [card(8, 1)],
      },
      turn: 2,
      startedAt: 1000,
    })

    const dirty = apply(
      g,
      'p1',
      { type: 'move', card: card(4, 0), to: null, index: 0, x: 250, y: 50 },
      1100,
    )
    const next = removePlayer(dirty, 'p1', 123, 1500)

    expect(next.active).toBe('p2')
    expect(next.turn).toBe(3)
    expect(next.startedAt).toBe(1500)
    expect(next.board).toEqual(g.board)
    expect(next.undo).toEqual([])
    expect('p1' in next.hands).toBe(false)
    expect(next.pile).toContain(card(5, 1))
    expect(next.pile).toContain(card(6, 1))
    assertConservation(next)
  })

  it('auto-places last remaining player and ends game when removing down to 1 active player', () => {
    const g = makeGame({
      order: ['p1', 'p2'],
      active: 'p1',
      board: [{ x: 50, y: 50, cards: [card(1, 0), card(2, 0), card(3, 0)] }],
      hands: { p1: [card(5, 1)], p2: [card(6, 1)] },
    })

    const ended = removePlayer(g, 'p2', 9, 2000)
    expect(ended.active).toBeNull()
    expect(ended.placements).toEqual([{ id: 'p1', rank: 1 }])
    expect('p2' in ended.hands).toBe(false)
    assertConservation(ended)

    // Unknown or already-finished player rejected
    const gFinished = makeGame({
      order: ['p2', 'p3'],
      active: 'p2',
      placements: [{ id: 'p1', rank: 1 }],
      hands: { p1: [], p2: [card(5, 1)], p3: [card(6, 1)] },
    })
    expect(() => removePlayer(gFinished, 'nobody', 1, 2000)).toThrow()
    expect(() => removePlayer(gFinished, 'p1', 1, 2000)).toThrow()
  })
})

describe('property-based invariants (fast-check)', () => {
  it('preserves exact card conservation, determinism, and valid committed boards across random action streams', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 8 }),
        fc.integer({ min: -1_000_000, max: 1_000_000 }),
        fc.array(
          fc.oneof(
            fc.constant({ kind: 'draw' as const }),
            fc.constant({ kind: 'skip' as const }),
            fc.constant({ kind: 'autoDraw' as const }),
            fc.constant({ kind: 'undo' as const }),
            fc.constant({ kind: 'reset' as const }),
            fc.record({
              kind: fc.constant('moveFree' as const),
              groupIdx: fc.nat(20),
              cardOffset: fc.nat(15),
              x: fc.integer({ min: 0, max: MAX_X }),
              y: fc.integer({ min: 0, max: 1000 }),
            }),
            fc.record({
              kind: fc.constant('moveJoin' as const),
              srcIdx: fc.nat(20),
              cardOffset: fc.nat(15),
              dstIdx: fc.nat(20),
              index: fc.nat(15),
            }),
            fc.record({
              kind: fc.constant('tryMeld' as const),
              i: fc.nat(20),
              j: fc.nat(20),
              k: fc.nat(20),
            }),
            fc.record({
              kind: fc.constant('tryPlay' as const),
              handIdx: fc.nat(20),
              dstIdx: fc.nat(20),
              index: fc.nat(15),
            }),
            fc.record({
              kind: fc.constant('remove' as const),
              playerIdx: fc.nat(7),
              seed: fc.integer({ min: 0, max: 10000 }),
            }),
          ),
          { minLength: 10, maxLength: 50 },
        ),
        (playerCount, seed, steps) => {
          const ids = Array.from({ length: playerCount }, (_, i) => `p${i + 1}`)
          let game = startGame(ids, seed, 1000)
          expect(game).toEqual(startGame(ids, seed, 1000))
          assertConservation(game)
          expect(validBoard(game.board)).toBe(true)

          let now = 1000
          for (const step of steps) {
            if (game.active === null) break
            now += 100
            const snapshotBefore = structuredClone(game)
            const actor = game.active

            let next: Game
            try {
              if (step.kind === 'skip') {
                next = skip(game, now)
              } else if (step.kind === 'autoDraw') {
                next = autoDraw(game, now)
              } else if (step.kind === 'remove') {
                const target = game.order[step.playerIdx % game.order.length]!
                next = removePlayer(game, target, step.seed, now)
              } else {
                let action: GameAction
                if (step.kind === 'draw') {
                  action = { type: 'draw' }
                } else if (step.kind === 'undo') {
                  action = { type: 'undo' }
                } else if (step.kind === 'reset') {
                  action = { type: 'reset' }
                } else if (step.kind === 'moveFree') {
                  if (game.board.length === 0) continue
                  const g = game.board[step.groupIdx % game.board.length]!
                  const c = g.cards[step.cardOffset % g.cards.length]!
                  action = { type: 'move', card: c, to: null, index: 0, x: step.x, y: step.y }
                } else if (step.kind === 'moveJoin') {
                  if (game.board.length < 2) continue
                  const src = game.board[step.srcIdx % game.board.length]!
                  const dst = game.board[step.dstIdx % game.board.length]!
                  const c = src.cards[step.cardOffset % src.cards.length]!
                  action = {
                    type: 'move',
                    card: c,
                    to: dst.cards[0]!,
                    index: step.index % (dst.cards.length + 1),
                    x: 0,
                    y: 0,
                  }
                } else if (step.kind === 'tryMeld') {
                  const hand = game.hands[actor]!
                  if (hand.length < 3) continue
                  const a = hand[step.i % hand.length]!
                  const b = hand[step.j % hand.length]!
                  const c = hand[step.k % hand.length]!
                  action = { type: 'meld', cards: [a, b, c] }
                } else {
                  const hand = game.hands[actor]!
                  if (hand.length === 0 || game.board.length === 0) continue
                  const c = hand[step.handIdx % hand.length]!
                  const dst = game.board[step.dstIdx % game.board.length]!
                  action = {
                    type: 'play',
                    card: c,
                    to: dst.cards[0]!,
                    index: step.index % (dst.cards.length + 1),
                  }
                }
                next = apply(game, actor, action, now)
              }
            } catch (err) {
              if (['draw', 'skip', 'autoDraw', 'remove'].includes(step.kind)) throw err
              expect(err).toBeInstanceOf(Error)
              expect(game).toEqual(snapshotBefore)
              continue
            }
            if (next.turn !== game.turn || step.kind === 'reset') {
              expect(validBoard(next.board)).toBe(true)
            }
            // Original state was never mutated
            expect(game).toEqual(snapshotBefore)
            // Conservation always holds
            assertConservation(next)
            // Undo never exceeds cap
            expect(next.undo.length).toBeLessThanOrEqual(UNDO_LIMIT)
            // Ended game always has a valid board
            if (next.active === null) {
              expect(validBoard(next.board)).toBe(true)
            }
            game = next
          }
        },
      ),
      { numRuns: 75 },
    )
  })
})
