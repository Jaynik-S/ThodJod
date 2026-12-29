import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Group, RoomView } from '@thodjod/shared'
import { HistoryDialog, locateHistoryEntry, type HistoryEntry } from './HistoryDialog'
import {
  countHistoryCategories,
  matchesHistoryFilter,
  resolveEntryKind,
  resolveHistoryItems,
} from './historyModel'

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
        name: 'Alex Morgan',
        avatar: 'fox',
        color: '#efc68e',
        connected: true,
        count: hand.length,
        rank: null,
      },
      {
        id: 'p2',
        name: 'Maya Chen',
        avatar: 'bear',
        color: '#eab2a2',
        connected: true,
        count: 10,
        rank: null,
      },
      {
        id: 'p3',
        name: 'Sam Rivera',
        avatar: 'frog',
        color: '#a9d3bf',
        connected: true,
        count: 0,
        rank: 1,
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

    expect(locateHistoryEntry({ at: 1000, text: 'Alex Morgan joined' }, board)).toBeNull()
    expect(locateHistoryEntry({ at: 2000, text: 'Alex Morgan drew a card' }, board)).toBeNull()
    expect(locateHistoryEntry({ at: 3000, text: 'Alex Morgan played a card' }, board)).toBeNull()
    expect(
      locateHistoryEntry({ at: 4000, text: 'Alex Morgan played', cards: [] }, board),
    ).toBeNull()
    expect(
      locateHistoryEntry({ at: 5000, text: 'Invalid', cards: [-1, 156, 1.5] }, board),
    ).toBeNull()
  })

  it('locates intact single-card and 3-card set plays on the board', () => {
    const aS = cardId(1, 0, 0)
    const twoS = cardId(2, 0, 0)
    const threeS = cardId(3, 0, 0)
    const fourS = cardId(4, 0, 0)
    const board: Group[] = [{ x: 40, y: 40, cards: [aS, twoS, threeS, fourS] }]

    const single = locateHistoryEntry(
      {
        at: 10_000,
        text: 'Maya Chen played 4♠',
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
        text: 'Alex Morgan played 7♠, 7♥, 7♣',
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
      text: 'Alex Morgan played 3♠',
      cards: [threeDeck0],
      groups: [[cardId(1, 0, 0), cardId(2, 0, 0), threeDeck0]],
    }

    // Physical card threeDeck0 moved into a different set while threeDeck1 sits in the old shape
    const movedBoard: Group[] = [
      { x: 20, y: 20, cards: [cardId(1, 0, 0), cardId(2, 0, 0), threeDeck1] },
      { x: 140, y: 20, cards: [threeDeck0, cardId(3, 1, 0), cardId(3, 2, 0)] },
    ]
    const moved = locateHistoryEntry(entry, movedBoard)
    expect(moved).toMatchObject({
      cards: [threeDeck0],
      status: 'changed',
      hint: 'Set changed',
      message: 'Located 3♠ — its set has changed since it was played.',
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

  it('notes when a played set has grown or been split across multiple sets', () => {
    const aS = cardId(1, 0, 0)
    const twoS = cardId(2, 0, 0)
    const threeS = cardId(3, 0, 0)
    const fourS = cardId(4, 0, 0)
    const entry: HistoryEntry = {
      at: 10_000,
      text: 'Alex Morgan played A♠, 2♠, 3♠',
      cards: [aS, twoS, threeS],
      groups: [[aS, twoS, threeS]],
    }

    const extended = locateHistoryEntry(entry, [{ x: 20, y: 20, cards: [aS, twoS, threeS, fourS] }])
    expect(extended).toMatchObject({
      cards: [aS, twoS, threeS],
      status: 'changed',
      hint: 'Set changed',
      message: 'Located A♠, 2♠, 3♠ — their set has changed since played.',
    })

    const split = locateHistoryEntry(entry, [
      { x: 20, y: 20, cards: [aS, twoS, cardId(3, 0, 1)] },
      { x: 140, y: 20, cards: [threeS, fourS, cardId(5, 0, 0)] },
    ])
    expect(split).toMatchObject({
      cards: [aS, twoS, threeS],
      status: 'changed',
      hint: 'Split (2 sets)',
      message: 'Located A♠, 2♠, 3♠ — split across 2 sets since played.',
    })
  })

  it('gracefully handles partially missing and fully missing played cards', () => {
    const c1 = cardId(10, 1, 0)
    const c2 = cardId(11, 1, 0)
    const c3 = cardId(12, 1, 0)
    const entry: HistoryEntry = {
      at: 10_000,
      text: 'Sam Rivera played 10♥, J♥, Q♥',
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

describe('historyModel classification and filtering', () => {
  it('classifies structured kinds and server-text fallbacks accurately', () => {
    expect(resolveEntryKind({ at: 1, text: 'Game started' })).toBe('system')
    expect(resolveEntryKind({ at: 2, text: 'Alex Morgan joined' })).toBe('system')
    expect(resolveEntryKind({ at: 3, text: 'Maya Chen drew a card' })).toBe('draw')
    expect(
      resolveEntryKind({
        at: 4,
        text: 'Maya Chen drew a card — starting board restored',
      }),
    ).toBe('draw')
    expect(resolveEntryKind({ at: 5, text: 'The draw pile is empty' })).toBe('draw')
    expect(resolveEntryKind({ at: 6, text: 'Alex Morgan drew automatically' })).toBe('auto')
    expect(resolveEntryKind({ at: 7, text: 'Alex Morgan was skipped and drew a card' })).toBe(
      'skip',
    )
    expect(resolveEntryKind({ at: 8, text: 'Alex Morgan played a card' })).toBe('play')
    expect(resolveEntryKind({ at: 9, text: 'Custom text', kind: 'skip' })).toBe('skip')
  })

  it('resolves actors, turns, places, and filter counts across structured and legacy entries', () => {
    const tenS = cardId(10, 0, 0)
    const jackS = cardId(11, 0, 0)
    const queenS = cardId(12, 0, 0)
    const sevenD = cardId(7, 3, 0)

    const room = makeRoom(
      [
        { at: 10_000, text: 'Game started' },
        { at: 20_000, text: 'Maya Chen drew a card', turn: 1, kind: 'draw', playerId: 'p2' },
        {
          at: 30_000,
          text: 'Alex Morgan played 7♦',
          cards: [sevenD],
          groups: [[cardId(5, 3, 0), cardId(6, 3, 0), sevenD]],
          turn: 2,
          kind: 'play',
          playerId: 'p1',
        },
        {
          at: 40_000,
          text: 'Maya Chen was skipped and drew a card',
          turn: 3,
          kind: 'skip',
          playerId: 'p2',
        },
        {
          at: 50_000,
          text: 'Sam Rivera played 10♠, J♠, Q♠',
          cards: [tenS, jackS, queenS],
          groups: [[tenS, jackS, queenS]],
          turn: 4,
          kind: 'play',
          playerId: 'p3',
          place: 1,
        },
        { at: 50_000, text: 'Sam Rivera placed #1', place: 1, playerId: 'p3' },
      ],
      [{ x: 20, y: 20, cards: [tenS, jackS, queenS] }],
    )

    const items = resolveHistoryItems(room.history, room.game!.board, room.players, room.me)
    expect(items).toHaveLength(5)

    // Latest first: T4 winning play
    expect(items[0]).toMatchObject({
      kind: 'play',
      turn: 4,
      place: 1,
      isMe: false,
      actorName: 'Sam Rivera',
      actionText: 'Played final 3-card set · finished 1st',
    })

    // T3 skipped turn
    expect(items[1]).toMatchObject({
      kind: 'skip',
      turn: 3,
      actionText: 'Timed out · skipped turn',
      subNote: 'Auto-drew 1 card (private)',
    })

    // T2 single-card play by me
    expect(items[2]).toMatchObject({
      kind: 'play',
      turn: 2,
      isMe: true,
      actionText: 'Played 1 card to a set',
    })

    // T1 manual draw
    expect(items[3]).toMatchObject({
      kind: 'draw',
      turn: 1,
      actionText: 'Drew 1 card from pile',
      subNote: 'Private draw',
    })

    // System event
    expect(items[4]).toMatchObject({
      kind: 'system',
      turn: undefined,
      actionText: 'Game started',
    })

    const counts = countHistoryCategories(items)
    expect(counts).toEqual({ all: 5, plays: 2, draws: 2, turns: 4 })
    expect(items.filter((i) => matchesHistoryFilter(i, 'plays'))).toHaveLength(2)
    expect(items.filter((i) => matchesHistoryFilter(i, 'draws'))).toHaveLength(2)
  })

  it('resolves drawnCard only for the viewer’s own draw entries and ignores invalid or opponent values', () => {
    const qH = cardId(12, 1, 0)
    const fiveC = cardId(5, 2, 1)
    const aceD = cardId(1, 3, 2)

    const room = makeRoom([
      {
        at: 10_000,
        text: 'Alex Morgan drew a card',
        turn: 1,
        kind: 'draw',
        playerId: 'p1',
        drawnCard: qH,
      },
      {
        at: 20_000,
        text: 'Alex Morgan drew automatically',
        turn: 2,
        kind: 'auto',
        playerId: 'p1',
        drawnCard: fiveC,
      },
      {
        at: 30_000,
        text: 'Alex Morgan was skipped and drew a card',
        turn: 3,
        kind: 'skip',
        playerId: 'p1',
        drawnCard: aceD,
      },
      {
        at: 40_000,
        text: 'Maya Chen drew a card',
        turn: 4,
        kind: 'draw',
        playerId: 'p2',
        drawnCard: cardId(9, 0, 0), // defense in depth: even if present, ignored for non-me
      },
      {
        at: 50_000,
        text: 'Alex Morgan drew a card',
        turn: 5,
        kind: 'draw',
        playerId: 'p1',
        drawnCard: 999, // invalid id ignored
      },
    ])

    const items = resolveHistoryItems(room.history, room.game!.board, room.players, room.me)

    expect(items[0]).toMatchObject({
      turn: 5,
      drawnCard: null,
      located: null,
      subNote: 'Private draw',
    })
    expect(items[1]).toMatchObject({
      turn: 4,
      isMe: false,
      drawnCard: null,
      located: null,
      subNote: 'Private draw',
    })
    expect(items[2]).toMatchObject({
      turn: 3,
      isMe: true,
      drawnCard: aceD,
      located: null,
      subNote: 'Auto-drew · only visible to you',
    })
    expect(items[3]).toMatchObject({
      turn: 2,
      isMe: true,
      drawnCard: fiveC,
      located: null,
      subNote: 'Auto-drew · only visible to you',
    })
    expect(items[4]).toMatchObject({
      turn: 1,
      isMe: true,
      drawnCard: qH,
      located: null,
      subNote: 'Only visible to you',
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

  it('renders editorial ledger structure, filter tabs, badges, locate/replay buttons, and preserves e2e text without leaking private hand', () => {
    const aS = cardId(1, 0, 0)
    const twoS = cardId(2, 0, 0)
    const threeS = cardId(3, 0, 0)
    const secretHandCard = cardId(13, 3, 2) // K♦ in private hand

    const room = makeRoom(
      [
        { at: 10_000, text: 'Alex Morgan joined' },
        { at: 20_000, text: 'Alex Morgan played a card' },
        { at: 30_000, text: 'Maya Chen drew a card', replayTurn: 2 },
        {
          at: 40_000,
          text: 'Alex Morgan played A♠, 2♠, 3♠',
          cards: [aS, twoS, threeS],
          groups: [[aS, twoS, threeS]],
          turn: 3,
          kind: 'play',
          playerId: 'p1',
          replayTurn: 3,
        },
        {
          at: 50_000,
          text: 'Sam Rivera played 9♣',
          cards: [cardId(9, 2, 1)],
          groups: [[cardId(8, 2, 1), cardId(9, 2, 1), cardId(10, 2, 1)]],
          turn: 4,
          kind: 'play',
          playerId: 'p3',
          place: 1,
        },
      ],
      [{ x: 20, y: 20, cards: [aS, twoS, threeS] }],
      [secretHandCard],
    )

    const html = renderToStaticMarkup(
      createElement(HistoryDialog, {
        room,
        replay: async () => null,
        onClose: () => {},
        onLocate: () => {},
      }),
    )

    // Header & filter tabs
    expect(html).toContain('4 turns · Latest first')
    expect(html).toContain('Click Locate to highlight sets')
    expect(html).toContain('role="tablist"')
    expect(html).toContain('Plays')
    expect(html).toContain('Draws')

    // Turn gutter & editorial copy (using set/sets)
    expect(html).toContain('T4')
    expect(html).toContain('T3')
    expect(html).toContain('T2')
    expect(html).toContain('1st')
    expect(html).toContain('You')
    expect(html).toContain('Played final card to a set · finished 1st')
    expect(html).toContain('Played a 3-card set')
    expect(html).toContain('Drew 1 card from pile')
    expect(html).toContain('Private draw')
    expect(html).toContain('Not on board')
    expect(html).toContain('Alex Morgan joined')
    expect(html).toContain('Played a card')

    expect(html).toContain('Maya Chen')
    expect(html).toMatch(/<button[^>]*>[^]*A♠[^]*2♠[^]*3♠[^]*<\/button>/)
    expect(html).toMatch(/<button[^>]*>[^]*9♣[^]*<\/button>/)
    expect(html).toContain('Locate')
    expect(html).toContain('Replay')

    // No button should have "drew" text
    const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? []
    expect(buttons.some((b) => /drew/i.test(b))).toBe(false)

    // Private hand card K♦ must never appear in history output
    expect(html).not.toContain('K♦')
  })

  it('renders an inline non-button card chip for your own drawn card while keeping opponents’ draws hidden', () => {
    const drawnHeart = cardId(7, 1, 0) // 7♥ (red)
    const drawnClub = cardId(10, 2, 1) // 10♣ (black)

    const room = makeRoom([
      {
        at: 10_000,
        text: 'Alex Morgan drew a card',
        turn: 1,
        kind: 'draw',
        playerId: 'p1',
        drawnCard: drawnHeart,
      },
      {
        at: 20_000,
        text: 'Maya Chen drew a card',
        turn: 2,
        kind: 'draw',
        playerId: 'p2',
      },
      {
        at: 30_000,
        text: 'Alex Morgan drew automatically',
        turn: 3,
        kind: 'auto',
        playerId: 'p1',
        drawnCard: drawnClub,
      },
    ])

    const html = renderToStaticMarkup(
      createElement(HistoryDialog, {
        room,
        onClose: () => {},
        onLocate: () => {},
      }),
    )

    expect(html).toContain('7♥')
    expect(html).toContain('10♣')
    expect(html).toContain('Only visible to you')
    expect(html).toContain('Auto-drew · only visible to you')
    expect(html).toContain('Private draw')
    expect(html).not.toContain('Locate')

    // Drawn card chips must NOT be rendered inside clickable buttons
    const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? []
    expect(buttons.some((b) => b.includes('7♥') || b.includes('10♣'))).toBe(false)
  })
})
