import { apply, autoDraw, type Game } from '@thodjod/game-engine'
import { rank, suit } from '@thodjod/shared'
import { describe, expect, it } from 'vitest'
import {
  DRAWN_HIGHLIGHT_MS,
  applyManualReorder,
  applySortMode,
  computeOrderedHand,
  createInitialHandState,
  detectDrawnCard,
  nextDrawnHighlight,
  syncHandState,
} from './useHand'

// Helper: physical card ID for (rank 1..13, suit 0..3, deck 0..2)
const cardId = (r: number, s: number, deck = 0) => deck * 52 + s * 13 + (r - 1)

function makeGame(myHand: number[], pile: number[]): Game {
  return {
    board: [],
    hands: { p1: [...myHand], p2: [cardId(11, 1, 1), cardId(12, 1, 1)] },
    pile: [...pile],
    active: 'p1',
    turn: 1,
    startedAt: 1000,
    placements: [],
    undo: [],
    order: ['p1', 'p2'],
    turnStart: [],
  }
}

describe('useHand pure helpers', () => {
  describe('active sort persistence & exact physical card insertion', () => {
    it('starts in manual mode preserving initial deal order', () => {
      const initial = [cardId(9, 2), cardId(2, 0), cardId(7, 3)]
      const state = createInitialHandState(initial)

      expect(state.sortMode).toBe('manual')
      expect(computeOrderedHand(state.manualOrder, initial, state.sortMode)).toEqual(initial)
    })

    it('keeps rank sort active when new cards arrive and inserts at exact sorted position', () => {
      const c9C = cardId(9, 2)
      const c2S = cardId(2, 0)
      const c7D = cardId(7, 3)
      const initial = [c9C, c2S, c7D]

      let state = createInitialHandState(initial)
      state = applySortMode(state, initial, 'rank')
      expect(state.sortMode).toBe('rank')
      expect(computeOrderedHand(state.manualOrder, initial, state.sortMode)).toEqual([
        c2S,
        c7D,
        c9C,
      ])

      // Draw 5♥ -> inserted between 2♠ and 7♦, sortMode stays 'rank'
      const c5H = cardId(5, 1)
      const nextHand = [...initial, c5H]
      state = syncHandState(state, nextHand)
      expect(state.sortMode).toBe('rank')
      expect(computeOrderedHand(state.manualOrder, nextHand, state.sortMode)).toEqual([
        c2S,
        c5H,
        c7D,
        c9C,
      ])
    })

    it('keeps suit sort active when new cards arrive and inserts at exact suit+rank position', () => {
      const c7D = cardId(7, 3)
      const c9S = cardId(9, 0)
      const c4C = cardId(4, 2)
      const initial = [c7D, c9S, c4C]

      let state = createInitialHandState(initial)
      state = applySortMode(state, initial, 'suit')
      expect(state.sortMode).toBe('suit')
      expect(computeOrderedHand(state.manualOrder, initial, state.sortMode)).toEqual([
        c7D,
        c4C,
        c9S,
      ])

      // Draw 2♠ -> inserted before 9♠
      const c2S = cardId(2, 0)
      const handAfterFirstDraw = [...initial, c2S]
      state = syncHandState(state, handAfterFirstDraw)
      expect(state.sortMode).toBe('suit')
      expect(computeOrderedHand(state.manualOrder, handAfterFirstDraw, state.sortMode)).toEqual([
        c7D,
        c4C,
        c2S,
        c9S,
      ])

      // Draw K♥ -> inserted between diamonds and clubs
      const cKH = cardId(13, 1)
      const handAfterSecondDraw = [...handAfterFirstDraw, cKH]
      state = syncHandState(state, handAfterSecondDraw)
      expect(state.sortMode).toBe('suit')
      expect(
        computeOrderedHand(state.manualOrder, handAfterSecondDraw, state.sortMode).map((id) => [
          suit(id),
          rank(id),
        ]),
      ).toEqual([
        [3, 7],
        [1, 13],
        [2, 4],
        [0, 2],
        [0, 9],
      ])
    })

    it.each(['rank', 'suit'] as const)('inserts a drawn club in ♦ ♥ ♣ ♠ order in %s mode', (mode) => {
      const sevens = [3, 1, 2, 0].map((s) => cardId(7, s))
      const hand = [sevens[3]!, sevens[0]!, sevens[1]!]
      const state = applySortMode(createInitialHandState(hand), hand, mode)
      expect(syncHandState(state, [...hand, sevens[2]!]).manualOrder).toEqual(sevens)
    })

    it('distinguishes duplicate rank+suit cards across decks by exact physical ID', () => {
      const threeSpadesDeck0 = cardId(3, 0, 0) // id 2
      const threeSpadesDeck1 = cardId(3, 0, 1) // id 54
      const threeSpadesDeck2 = cardId(3, 0, 2) // id 106
      const aceSpadesDeck0 = cardId(1, 0, 0) // id 0 (falsy card ID)
      const threeHeartsDeck0 = cardId(3, 1, 0)

      const initial = [threeHeartsDeck0, threeSpadesDeck2]
      let state = applySortMode(createInitialHandState(initial), initial, 'rank')
      expect(computeOrderedHand(state.manualOrder, initial, state.sortMode)).toEqual([
        threeHeartsDeck0,
        threeSpadesDeck2,
      ])

      // Draw deck-0 3♠ -> placed before deck-2 3♠ by physical ID tie-breaker
      const hand2 = [...initial, threeSpadesDeck0]
      state = syncHandState(state, hand2)
      expect(computeOrderedHand(state.manualOrder, hand2, state.sortMode)).toEqual([
        threeHeartsDeck0,
        threeSpadesDeck0,
        threeSpadesDeck2,
      ])

      // Draw deck-1 3♠ and deck-0 A♠ (id 0) -> inserted at exact deterministic indices
      const hand3 = [...hand2, threeSpadesDeck1]
      state = syncHandState(state, hand3)
      expect(computeOrderedHand(state.manualOrder, hand3, state.sortMode)).toEqual([
        threeHeartsDeck0,
        threeSpadesDeck0,
        threeSpadesDeck1,
        threeSpadesDeck2,
      ])

      const hand4 = [...hand3, aceSpadesDeck0]
      state = syncHandState(state, hand4)
      expect(computeOrderedHand(state.manualOrder, hand4, state.sortMode)).toEqual([
        aceSpadesDeck0,
        threeHeartsDeck0,
        threeSpadesDeck0,
        threeSpadesDeck1,
        threeSpadesDeck2,
      ])
    })

    it('keeps applySortMode idempotent when already sorted in that mode', () => {
      const hand = [cardId(8, 2), cardId(2, 0), cardId(5, 1)]
      const sorted = applySortMode(createInitialHandState(hand), hand, 'rank')
      expect(applySortMode(sorted, hand, 'rank')).toBe(sorted)
    })
  })

  describe('manual reorder transitions & appending new cards', () => {
    it('switches from rank sort to manual mode on drag reorder and appends subsequent draws', () => {
      const c2S = cardId(2, 0)
      const c5H = cardId(5, 1)
      const c9C = cardId(9, 2)
      const hand = [c9C, c2S, c5H]

      // Start in rank sort: [2♠, 5♥, 9♣]
      let state = applySortMode(createInitialHandState(hand), hand, 'rank')
      expect(state.sortMode).toBe('rank')

      // Drag 9♣ (index 2) to front (index 0) -> switches to manual: [9♣, 2♠, 5♥]
      state = applyManualReorder(state, hand, 2, 0)
      expect(state.sortMode).toBe('manual')
      expect(computeOrderedHand(state.manualOrder, hand, state.sortMode)).toEqual([c9C, c2S, c5H])

      // New card A♠ (id 0) arrives -> appended at the end rather than re-sorted to front
      const cAS = cardId(1, 0)
      const afterDraw = [...hand, cAS]
      state = syncHandState(state, afterDraw)
      expect(state.sortMode).toBe('manual')
      expect(computeOrderedHand(state.manualOrder, afterDraw, state.sortMode)).toEqual([
        c9C,
        c2S,
        c5H,
        cAS,
      ])
    })

    it('switches from suit sort to manual mode on drag reorder and can re-enable sort later', () => {
      const c10S = cardId(10, 0)
      const c3H = cardId(3, 1)
      const c6D = cardId(6, 3)
      const hand = [c6D, c3H, c10S]

      // Suit sort: [6♦, 3♥, 10♠]
      let state = applySortMode(createInitialHandState(hand), hand, 'suit')
      state = applyManualReorder(state, hand, 0, 2)
      expect(state.sortMode).toBe('manual')
      expect(computeOrderedHand(state.manualOrder, hand, state.sortMode)).toEqual([c3H, c10S, c6D])

      // Re-enabling rank sort restores rank order: [3♥, 6♦, 10♠]
      state = applySortMode(state, hand, 'rank')
      expect(state.sortMode).toBe('rank')
      expect(computeOrderedHand(state.manualOrder, hand, state.sortMode)).toEqual([c3H, c6D, c10S])
    })

    it('ignores no-op or out-of-bounds reorders without leaving active sort mode', () => {
      const hand = [cardId(9, 2), cardId(2, 0), cardId(5, 1)]
      const ranked = applySortMode(createInitialHandState(hand), hand, 'rank')

      expect(applyManualReorder(ranked, hand, 1, 1)).toBe(ranked)
      expect(applyManualReorder(ranked, hand, -1, 2)).toBe(ranked)
      expect(applyManualReorder(ranked, hand, 5, 0)).toBe(ranked)
      expect(ranked.sortMode).toBe('rank')
    })

    it('clamps target index on manual reorder and preserves referential equality on repeated snapshots', () => {
      const c1 = cardId(4, 0)
      const c2 = cardId(7, 1)
      const c3 = cardId(11, 2)
      const hand = [c1, c2, c3]

      let state = createInitialHandState(hand)
      state = applyManualReorder(state, hand, 0, 99)
      expect(state.manualOrder).toEqual([c2, c3, c1])

      // Repeated snapshot (new array, same cards) keeps exact same state reference
      expect(syncHandState(state, [c1, c2, c3])).toBe(state)
    })

    it('prunes removed cards so a fresh game dealing the same ID does not reuse old slots', () => {
      const c1 = cardId(2, 0)
      const c2 = cardId(6, 1)
      const c3 = cardId(9, 2)
      const c4 = cardId(12, 3)

      let state = createInitialHandState([c3, c1, c2])
      // Play c1 -> pruned from manualOrder
      state = syncHandState(state, [c2, c3])
      expect(state.manualOrder).toEqual([c3, c2])

      // New game deals [c4, c1] -> c1 is appended after c4, not restored ahead of c2
      state = syncHandState(state, [c4, c1])
      expect(state.manualOrder).toEqual([c4, c1])
    })
  })

  describe('drawn-card detection & highlight lifecycle', () => {
    it('keeps the glow for five seconds', () => {
      expect(DRAWN_HIGHLIGHT_MS).toBe(5000)
    })

    it('avoids false highlights on initial deal, empty-to-dealt transition, repeated snapshots, and removals', () => {
      const initial = [cardId(2, 0), cardId(5, 1), cardId(9, 2)]

      // Initial mount (prevHand = null)
      expect(detectDrawnCard(null, initial)).toBeNull()

      // Initial deal from empty hand (both multi-card and single-card)
      expect(detectDrawnCard([], initial)).toBeNull()
      expect(detectDrawnCard([], [cardId(7, 3)])).toBeNull()

      // Repeated identical snapshot (new reference, same order or different order)
      expect(detectDrawnCard(initial, [...initial])).toBeNull()
      expect(detectDrawnCard(initial, [initial[2]!, initial[0]!, initial[1]!])).toBeNull()

      // Removed card (play 1 card or 3-card meld or empty hand)
      expect(detectDrawnCard(initial, [initial[0]!, initial[2]!])).toBeNull()
      expect(detectDrawnCard(initial, [])).toBeNull()

      // Multi-card bulk addition or hand replacement (new game deal)
      expect(detectDrawnCard(initial, [...initial, cardId(10, 3), cardId(11, 3)])).toBeNull()
      expect(detectDrawnCard([cardId(1, 0), cardId(2, 0)], [cardId(1, 0), cardId(9, 3)])).toBeNull()
    })

    it('detects manual draw, server auto-draw, card ID 0, and duplicate rank+suit physical IDs', () => {
      const aceSpadesDeck0 = cardId(1, 0, 0) // 0
      const threeSpadesDeck0 = cardId(3, 0, 0) // 2
      const threeSpadesDeck1 = cardId(3, 0, 1) // 54
      const nineHearts = cardId(9, 1, 0)

      // Real game-engine manual draw -> detects card ID 0
      const game1 = makeGame([threeSpadesDeck0, nineHearts], [aceSpadesDeck0, cardId(4, 2)])
      const afterManualDraw = apply(game1, 'p1', { type: 'draw' }, 2000)
      expect(detectDrawnCard(game1.hands.p1!, afterManualDraw.hands.p1!)).toBe(aceSpadesDeck0)

      // Real game-engine server autoDraw -> detects exact duplicate 3♠ physical ID (54, not 2)
      const game2 = makeGame([threeSpadesDeck0, nineHearts], [threeSpadesDeck1, cardId(8, 3)])
      const afterAutoDraw = autoDraw(game2, 3000)
      expect(detectDrawnCard(game2.hands.p1!, afterAutoDraw.hands.p1!)).toBe(threeSpadesDeck1)
    })

    it('maintains highlight across repeated snapshots, clears on drawn card removal or new deal, and replaces on next draw', () => {
      const c1 = cardId(2, 0)
      const c2 = cardId(5, 1)
      const c3 = cardId(8, 2)
      const cDrawn1 = cardId(11, 3)
      const cDrawn2 = cardId(4, 1)

      // Initial mount -> no highlight
      let highlight = nextDrawnHighlight(null, null, [c1, c2, c3])
      expect(highlight).toBeNull()

      // First draw -> sets highlight with seq 1
      const hand1 = [c1, c2, c3, cDrawn1]
      highlight = nextDrawnHighlight(highlight, [c1, c2, c3], hand1)
      expect(highlight).toEqual({ id: cDrawn1, seq: 1 })

      // Repeated snapshot (e.g. opponent board move) -> preserves exact reference (does not reset timer)
      const afterRepeat = nextDrawnHighlight(highlight, hand1, [...hand1])
      expect(afterRepeat).toBe(highlight)

      // Unrelated card played -> keeps existing highlight without false new highlight
      const handWithoutC1 = [c2, c3, cDrawn1]
      const afterUnrelatedRemoval = nextDrawnHighlight(highlight, hand1, handWithoutC1)
      expect(afterUnrelatedRemoval).toBe(highlight)

      // Second draw before 3s timeout -> replaces highlight with new card & bumped seq
      const hand2 = [c2, c3, cDrawn1, cDrawn2]
      const afterSecondDraw = nextDrawnHighlight(afterUnrelatedRemoval, handWithoutC1, hand2)
      expect(afterSecondDraw).toEqual({ id: cDrawn2, seq: 2 })

      // Highlighted card itself is played -> clears immediately
      const afterPlayedDrawn = nextDrawnHighlight(afterSecondDraw, hand2, [c2, c3, cDrawn1])
      expect(afterPlayedDrawn).toBeNull()

      // New game deal that happens to share the previously highlighted physical ID -> clears stale highlight
      const freshGameHand = [cDrawn2, cardId(10, 0), cardId(12, 1), cardId(13, 2)]
      const afterNewDeal = nextDrawnHighlight(afterSecondDraw, hand2, freshGameHand)
      expect(afterNewDeal).toBeNull()
    })
  })
})
