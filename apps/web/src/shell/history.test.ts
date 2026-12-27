import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Group, RoomView } from '@thodjod/shared'
import { HistoryDialog, locateHistoryEntry, type HistoryEntry } from './HistoryDialog'

const cardId = (rank: number, suit: number, deck = 0) => deck * 52 + suit * 13 + (rank - 1)

function makeRoom(
  history: HistoryEntry[],
  board: Group[] | null = [],
  hand: number[] = [],
): RoomView {
  return {
    code: 'ABC12',
    version: 3,
    now: 60_000,
    me: 'p1',
    host: 'p1',
    locked: false,
    handSize: 16,
    timer: { seconds: 60, mode: 'off' },
    players: [
      {
        id: 'p1',
        name: 'Alex',
        avatar: 'fox',
        color: '#efc68e',
        connected: true,
        count: hand.length,
        rank: null,
      },
      {
        id: 'p2',
        name: 'Maya',
        avatar: 'bear',
        color: '#eab2a2',
        connected: true,
        count: 10,
        rank: null,
      },
    ],
    history,
    game:
      board === null
        ? null
        : {
            board,
            hand,
            active: 'p1',
            turn: 4,
            canUndo: false,
            dirty: false,
            valid: true,
            pileCount: 80,
            deadline: null,
            skipAt: null,
          },
  }
}

describe('locateHistoryEntry', () => {
  it('returns null for plain, draw, legacy, or empty card entries', () => {
    const board: Group[] = [{ x: 20, y: 20, cards: [cardId(1, 0), cardId(2, 0), cardId(3, 0)] }]

    expect(locateHistoryEntry({ at: 1000, text: 'Alex joined' }, board)).toBeNull()
    expect(locateHistoryEntry({ at: 2000, text: 'Alex drew a card' }, board)).toBeNull()
    expect(locateHistoryEntry({ at: 3000, text: 'Alex played a card' }, board)).toBeNull()
    expect(locateHistoryEntry({ at: 4000, text: 'Alex played', cards: [] }, board)).toBeNull()
    expect(
      locateHistoryEntry({ at: 5000, text: 'Invalid', cards: [-1, 156, 1.5] }, board),
    ).toBeNull()
  })

  it('locates intact single-card and 3-card meld plays on the board', () => {
    const aS = cardId(1, 0, 0)
    const twoS = cardId(2, 0, 0)
    const threeS = cardId(3, 0, 0)
    const fourS = cardId(4, 0, 0)
    const board: Group[] = [{ x: 40, y: 40, cards: [aS, twoS, threeS, fourS] }]

    const single = locateHistoryEntry(
      {
        at: 10_000,
        text: 'Maya played 4♠',
        cards: [fourS],
        groups: [[aS, twoS, threeS, fourS]],
      },
      board,
    )
    expect(single).toMatchObject({
      cards: [fourS],
      missing: [],
      status: 'intact',
      hint: 'Locate',
      message: 'Located 4♠ on the board.',
    })

    const sevenS = cardId(7, 0, 0)
    const sevenH = cardId(7, 1, 0)
    const sevenC = cardId(7, 2, 0)
    // Same physical cards in a different order inside the same set still count as intact
    const setBoard: Group[] = [{ x: 160, y: 40, cards: [sevenC, sevenS, sevenH] }]
    const meld = locateHistoryEntry(
      {
        at: 20_000,
        text: 'Alex played 7♠, 7♥, 7♣',
        cards: [sevenS, sevenH, sevenC],
        groups: [[sevenS, sevenH, sevenC]],
      },
      setBoard,
    )
    expect(meld).toMatchObject({
      cards: [sevenS, sevenH, sevenC],
      missing: [],
      status: 'intact',
      message: 'Located 7♠, 7♥, 7♣ on the board.',
    })
  })

  it('matches exact physical card ids when duplicate rank/suit cards exist from other decks', () => {
    const threeDeck0 = cardId(3, 0, 0)
    const threeDeck1 = cardId(3, 0, 1)
    const entry: HistoryEntry = {
      at: 10_000,
      text: 'Alex played 3♠',
      cards: [threeDeck0],
      groups: [[cardId(1, 0, 0), cardId(2, 0, 0), threeDeck0]],
    }

    // Physical card threeDeck0 moved into a different meld while threeDeck1 sits in the old shape
    const movedBoard: Group[] = [
      { x: 20, y: 20, cards: [cardId(1, 0, 0), cardId(2, 0, 0), threeDeck1] },
      { x: 140, y: 20, cards: [threeDeck0, cardId(3, 1, 0), cardId(3, 2, 0)] },
    ]
    const moved = locateHistoryEntry(entry, movedBoard)
    expect(moved).toMatchObject({
      cards: [threeDeck0],
      status: 'changed',
      hint: 'Meld changed',
      message: 'Located 3♠ — its meld has changed since it was played.',
    })

    // Physical card threeDeck0 is absent while duplicate threeDeck1 is still on the board
    const onlyDuplicateBoard: Group[] = [
      { x: 20, y: 20, cards: [cardId(1, 0, 0), cardId(2, 0, 0), threeDeck1] },
    ]
    const missing = locateHistoryEntry(entry, onlyDuplicateBoard)
    expect(missing).toMatchObject({
      cards: [],
      missing: [threeDeck0],
      status: 'missing',
      hint: 'Not on board',
      message: '3♠ is no longer on the board.',
    })
  })

  it('notes when a played meld has grown or been split across multiple melds', () => {
    const aS = cardId(1, 0, 0)
    const twoS = cardId(2, 0, 0)
    const threeS = cardId(3, 0, 0)
    const fourS = cardId(4, 0, 0)
    const entry: HistoryEntry = {
      at: 10_000,
      text: 'Alex played A♠, 2♠, 3♠',
      cards: [aS, twoS, threeS],
      groups: [[aS, twoS, threeS]],
    }

    const extended = locateHistoryEntry(entry, [{ x: 20, y: 20, cards: [aS, twoS, threeS, fourS] }])
    expect(extended).toMatchObject({
      cards: [aS, twoS, threeS],
      status: 'changed',
      hint: 'Meld changed',
      message: 'Located A♠, 2♠, 3♠ — their meld has changed since played.',
    })

    const split = locateHistoryEntry(entry, [
      { x: 20, y: 20, cards: [aS, twoS, cardId(3, 0, 1)] },
      { x: 140, y: 20, cards: [threeS, fourS, cardId(5, 0, 0)] },
    ])
    expect(split).toMatchObject({
      cards: [aS, twoS, threeS],
      status: 'changed',
      hint: 'Split (2 melds)',
      message: 'Located A♠, 2♠, 3♠ — split across 2 melds since played.',
    })
  })

  it('gracefully handles partially missing and fully missing played cards', () => {
    const c1 = cardId(10, 1, 0)
    const c2 = cardId(11, 1, 0)
    const c3 = cardId(12, 1, 0)
    const entry: HistoryEntry = {
      at: 10_000,
      text: 'Sam played 10♥, J♥, Q♥',
      cards: [c1, c2, c3],
      groups: [[c1, c2, c3]],
    }

    const partial = locateHistoryEntry(entry, [{ x: 20, y: 20, cards: [c1, c2, cardId(12, 1, 1)] }])
    expect(partial).toMatchObject({
      cards: [c1, c2],
      missing: [c3],
      status: 'partial',
      hint: '2 of 3 on board',
      message: 'Located 2 of 3 cards (10♥, J♥) — Q♥ is no longer on the board.',
    })

    const allMissingNonEmpty = locateHistoryEntry(entry, [
      { x: 20, y: 20, cards: [cardId(1, 0), cardId(2, 0), cardId(3, 0)] },
    ])
    expect(allMissingNonEmpty).toMatchObject({
      cards: [],
      missing: [c1, c2, c3],
      status: 'missing',
      message: '10♥, J♥, Q♥ are no longer on the board.',
    })

    const noBoard = locateHistoryEntry(entry, null)
    expect(noBoard).toMatchObject({
      cards: [],
      missing: [c1, c2, c3],
      status: 'missing',
      message: '10♥, J♥, Q♥ are not on the board.',
    })
  })
})

describe('HistoryDialog rendering', () => {
  it('renders empty state when there is no history', () => {
    const html = renderToStaticMarkup(
      createElement(HistoryDialog, {
        room: makeRoom([]),
        onClose: () => {},
        onLocate: () => {},
      }),
    )

    expect(html).toContain('History')
    expect(html).toContain('No moves yet.')
  })

  it('renders clickable buttons only for plays with cards and keeps plain/draw entries unclickable without leaking private hand', () => {
    const aS = cardId(1, 0, 0)
    const twoS = cardId(2, 0, 0)
    const threeS = cardId(3, 0, 0)
    const secretHandCard = cardId(13, 3, 2) // K♦ in private hand

    const room = makeRoom(
      [
        { at: 10_000, text: 'Alex joined' },
        { at: 20_000, text: 'Alex played a card' },
        { at: 30_000, text: 'Maya drew a card' },
        {
          at: 40_000,
          text: 'Alex played A♠, 2♠, 3♠',
          cards: [aS, twoS, threeS],
          groups: [[aS, twoS, threeS]],
        },
        {
          at: 50_000,
          text: 'Maya played 9♣',
          cards: [cardId(9, 2, 1)],
          groups: [[cardId(8, 2, 1), cardId(9, 2, 1), cardId(10, 2, 1)]],
        },
      ],
      [{ x: 20, y: 20, cards: [aS, twoS, threeS] }],
      [secretHandCard],
    )

    const html = renderToStaticMarkup(
      createElement(HistoryDialog, {
        room,
        onClose: () => {},
        onLocate: () => {},
      }),
    )

    // Close button + 2 clickable play entries = 3 buttons total (plain/legacy/draw entries are NOT buttons)
    const buttonCount = html.match(/<button\b/g)?.length ?? 0
    expect(buttonCount).toBe(3)

    expect(html).toContain('Alex joined')
    expect(html).toContain('Alex played a card')
    expect(html).toContain('Maya drew a card')
    expect(html).toContain('Alex played A♠, 2♠, 3♠')
    expect(html).toContain('Locate')
    expect(html).toContain('Maya played 9♣')
    expect(html).toContain('Not on board')

    // Private hand card K♦ must never appear in history output
    expect(html).not.toContain('K♦')
  })
})
