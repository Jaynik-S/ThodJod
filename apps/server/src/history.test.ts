import { describe, expect, it } from 'vitest'
import { apply, type Game } from '@thodjod/game-engine'
import type { Group } from '@thodjod/shared'
import { cardLabel, playedEntry } from './history.js'

const cardId = (rank: number, suit: number, deck = 0) => deck * 52 + suit * 13 + (rank - 1)

describe('playedEntry', () => {
  it('formats rank and suit for all suits and face cards', () => {
    expect(cardLabel(cardId(1, 0, 0))).toBe('A♠')
    expect(cardLabel(cardId(10, 1, 1))).toBe('10♥')
    expect(cardLabel(cardId(11, 2, 2))).toBe('J♣')
    expect(cardLabel(cardId(12, 3, 0))).toBe('Q♦')
    expect(cardLabel(cardId(13, 0, 1))).toBe('K♠')
  })

  it('records a single played card with its exact id and full original meld', () => {
    const aS = cardId(1, 0, 0)
    const twoS = cardId(2, 0, 0)
    const threeS = cardId(3, 0, 0)
    const fourS = cardId(4, 0, 1)
    const board: Group[] = [
      { x: 40, y: 60, cards: [aS, twoS, threeS, fourS] },
      { x: 180, y: 60, cards: [cardId(7, 1), cardId(7, 2), cardId(7, 3)] },
    ]

    const entry = playedEntry('Alex', [fourS], board)

    expect(entry).toEqual({
      text: 'Alex played 4♠',
      cards: [fourS],
      groups: [[aS, twoS, threeS, fourS]],
    })
  })

  it('distinguishes duplicate rank/suit cards from different decks by physical card id', () => {
    const threeDeck0 = cardId(3, 0, 0)
    const threeDeck2 = cardId(3, 0, 2)
    const board: Group[] = [
      { x: 40, y: 60, cards: [cardId(1, 0, 0), cardId(2, 0, 0), threeDeck0] },
      { x: 180, y: 60, cards: [threeDeck2, cardId(3, 1, 1), cardId(3, 2, 1)] },
    ]

    const entry = playedEntry('Maya', [threeDeck2], board)

    expect(entry.text).toBe('Maya played 3♠')
    expect(entry.cards).toEqual([threeDeck2])
    expect(entry.groups).toEqual([[threeDeck2, cardId(3, 1, 1), cardId(3, 2, 1)]])
  })

  it('records a 3-card meld in board meld order including Ace-high runs and sets', () => {
    const qH = cardId(12, 1, 0)
    const kH = cardId(13, 1, 0)
    const aH = cardId(1, 1, 0)
    const runBoard: Group[] = [{ x: 100, y: 100, cards: [qH, kH, aH] }]

    // Caller supplies cards in selection order rather than sorted meld order
    const runEntry = playedEntry('Sam', [aH, kH, qH], runBoard)
    expect(runEntry).toEqual({
      text: 'Sam played Q♥, K♥, A♥',
      cards: [qH, kH, aH],
      groups: [[qH, kH, aH]],
    })

    const tenS = cardId(10, 0, 1)
    const tenC = cardId(10, 2, 0)
    const tenD = cardId(10, 3, 2)
    const setBoard: Group[] = [{ x: 240, y: 100, cards: [tenS, tenC, tenD] }]

    const setEntry = playedEntry('Priya', [tenD, tenS, tenC], setBoard)
    expect(setEntry).toEqual({
      text: 'Priya played 10♠, 10♣, 10♦',
      cards: [tenS, tenC, tenD],
      groups: [[tenS, tenC, tenD]],
    })
  })

  it('captures distinct groups when cards belong to multiple board melds', () => {
    const g1 = [cardId(1, 0), cardId(2, 0), cardId(3, 0)]
    const g2 = [cardId(8, 2), cardId(9, 2), cardId(10, 2)]
    const board: Group[] = [
      { x: 20, y: 20, cards: g1 },
      { x: 120, y: 20, cards: g2 },
    ]

    const entry = playedEntry('Alex', [g2[2]!, g1[0]!], board)
    expect(entry).toEqual({
      text: 'Alex played A♠, 10♣',
      cards: [g1[0]!, g2[2]!],
      groups: [g1, g2],
    })
  })

  it('excludes private off-board cards, duplicates, and invalid ids', () => {
    const publicCard = cardId(5, 3, 0)
    const privateHandCard = cardId(13, 1, 2)
    const privatePileCard = cardId(2, 2, 1)
    const board: Group[] = [{ x: 50, y: 50, cards: [cardId(4, 3, 0), publicCard, cardId(6, 3, 0)] }]

    const mixed = playedEntry(
      'Alex',
      [privateHandCard, publicCard, publicCard, -1, 156, privatePileCard],
      board,
    )
    expect(mixed).toEqual({
      text: 'Alex played 5♦',
      cards: [publicCard],
      groups: [[cardId(4, 3, 0), publicCard, cardId(6, 3, 0)]],
    })
    expect(mixed.text).not.toContain('K♥')
    expect(mixed.text).not.toContain('2♣')

    const allPrivate = playedEntry('Alex', [privateHandCard, privatePileCard], board)
    expect(allPrivate).toEqual({
      text: 'Alex played',
      cards: [],
      groups: [],
    })
  })

  it('clones board group membership so later board mutations do not alter history', () => {
    const g = [cardId(6, 0), cardId(7, 0), cardId(8, 0)]
    const board: Group[] = [{ x: 40, y: 40, cards: g }]

    const entry = playedEntry('Alex', [g[1]!], board)
    board[0]!.cards.push(cardId(9, 0))
    board.splice(0, 1)

    expect(entry.cards).toEqual([cardId(7, 0)])
    expect(entry.groups).toEqual([[cardId(6, 0), cardId(7, 0), cardId(8, 0)]])
  })

  it('matches post-apply game-engine board state for meld and play actions', () => {
    const aS = cardId(1, 0, 0)
    const twoS = cardId(2, 0, 0)
    const threeS = cardId(3, 0, 0)
    const fourS = cardId(4, 0, 0)
    const secretP1 = cardId(13, 3, 2)
    const secretP2 = cardId(12, 2, 2)

    const used = new Set([aS, twoS, threeS, fourS, secretP1, secretP2])
    const pile = Array.from({ length: 156 }, (_, i) => i).filter((id) => !used.has(id))

    const start: Game = {
      board: [],
      hands: { p1: [threeS, aS, twoS, secretP1], p2: [fourS, secretP2] },
      pile,
      active: 'p1',
      turn: 1,
      startedAt: 1000,
      placements: [],
      undo: [],
      order: ['p1', 'p2'],
      turnStart: [],
    }

    const afterMeld = apply(start, 'p1', { type: 'meld', cards: [threeS, aS, twoS] }, 2000)
    const meldEntry = playedEntry('Alex', [threeS, aS, twoS], afterMeld.board)
    expect(meldEntry).toEqual({
      text: 'Alex played A♠, 2♠, 3♠',
      cards: [aS, twoS, threeS],
      groups: [[aS, twoS, threeS]],
    })

    const afterPlay = apply(afterMeld, 'p2', { type: 'play', card: fourS, to: aS, index: 3 }, 3000)
    const playEntry = playedEntry('Maya', [fourS], afterPlay.board)
    expect(playEntry).toEqual({
      text: 'Maya played 4♠',
      cards: [fourS],
      groups: [[aS, twoS, threeS, fourS]],
    })
  })
})
