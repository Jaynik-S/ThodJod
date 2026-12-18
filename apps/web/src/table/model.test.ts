import { apply, isMeld, type Game } from '@thodjod/game-engine'
import { rank, suit, type Group, type RoomView } from '@thodjod/shared'
import { describe, expect, it } from 'vitest'
import {
  BOARD_MIN_HEIGHT,
  BOARD_WIDTH,
  CARD_HEIGHT,
  CARD_STEP,
  MAX_BOARD_X,
  clampBoardPosition,
  clientToBoard,
  computeBoardLogicalHeight,
  computeBoardScale,
  computeHandLayout,
  computeHandReorderIndex,
  computeInsertionIndex,
  computeTimerState,
  findDropTargetGroup,
  findOpenSplitPosition,
  getControlsState,
  groupHeight,
  insertionLineY,
  reorderHand,
  resolveBoardDragDrop,
  resolveHandPlayDrop,
  sortHandByRank,
  sortHandBySuit,
  syncHandOrder,
  toggleHandSelection,
} from './model'

// Helper: card ID for (rank 1..13, suit 0..3, deck 0..2)
const cardId = (r: number, s: number, deck = 0) => deck * 52 + s * 13 + (r - 1)

function makeGame(board: Group[], myHand: number[], active: string | null = 'p1'): Game {
  return {
    board,
    hands: { p1: [...myHand], p2: [cardId(9, 1, 1), cardId(10, 1, 1)] },
    pile: [cardId(2, 3, 2), cardId(3, 3, 2), cardId(4, 3, 2)],
    active,
    turn: 1,
    startedAt: 1000,
    placements: [],
    undo: [],
    order: ['p1', 'p2'],
    turnStart: board.map((g) => ({ x: g.x, y: g.y, cards: [...g.cards] })),
  }
}

function makeRoomView(
  overrides?: Omit<Partial<RoomView>, 'game'> & {
    game?: Partial<NonNullable<RoomView['game']>> | null
  },
): RoomView {
  const baseGame: NonNullable<RoomView['game']> = {
    board: [],
    hand: [cardId(7, 0), cardId(7, 1), cardId(7, 2), cardId(3, 0, 1)],
    active: 'p1',
    turn: 1,
    canUndo: false,
    dirty: false,
    valid: true,
    pileCount: 40,
    deadline: null,
    skipAt: null,
  }
  return {
    code: 'ABC12',
    version: 1,
    now: 10_000,
    me: 'p1',
    host: 'p1',
    locked: false,
    timer: { seconds: 60, mode: 'off' },
    players: [
      { id: 'p1', name: 'Alex Morgan', color: '#efc68e', connected: true, count: 4, rank: null },
      { id: 'p2', name: 'Maya Chen', color: '#eab2a2', connected: true, count: 8, rank: null },
    ],
    history: [],
    ...overrides,
    game: overrides?.game === null ? null : { ...baseGame, ...overrides?.game },
  }
}

describe('ThodJod table interaction logic', () => {
  describe('A2345 split at 3 -> join back OR play duplicate 3 from hand', () => {
    const aS = cardId(1, 0, 0)
    const twoS = cardId(2, 0, 0)
    const threeSBoard = cardId(3, 0, 0)
    const fourS = cardId(4, 0, 0)
    const fiveS = cardId(5, 0, 0)
    const threeSHand = cardId(3, 0, 1) // duplicate 3♠ from second deck

    it('splits A2345 at 3♠ via drag free placement and joins 345 back onto A2', () => {
      const initialBoard: Group[] = [
        { x: 200, y: 120, cards: [aS, twoS, threeSBoard, fourS, fiveS] },
      ]
      let game = makeGame(initialBoard, [threeSHand])

      // 1. Drag 3♠ (index 2) to free space at x=340, y=140
      const splitAction = resolveBoardDragDrop({
        board: game.board,
        sourceGroupId: aS,
        cardId: threeSBoard,
        cardIndex: 2,
        pointerX: 375,
        pointerY: 160,
        dropTopLeftX: 340,
        dropTopLeftY: 140,
      })

      expect(splitAction).toEqual({
        type: 'move',
        card: threeSBoard,
        to: null,
        index: 0,
        x: 340,
        y: 140,
      })

      game = apply(game, 'p1', splitAction!, 2000)
      expect(game.board).toHaveLength(2)
      expect(game.board[0]!.cards).toEqual([aS, twoS])
      expect(isMeld(game.board[0]!.cards)).toBe(false)
      expect(game.board[1]!.cards).toEqual([threeSBoard, fourS, fiveS])
      expect(isMeld(game.board[1]!.cards)).toBe(true)

      // 2. Drag 3♠ (top of [3♠, 4♠, 5♠]) onto lower body of [A♠, 2♠] (append at index 2)
      const joinAction = resolveBoardDragDrop({
        board: game.board,
        sourceGroupId: threeSBoard,
        cardId: threeSBoard,
        cardIndex: 0,
        pointerX: 235,
        pointerY: 120 + 80, // body of 2♠
        dropTopLeftX: 200,
        dropTopLeftY: 185,
      })

      expect(joinAction).toEqual({
        type: 'move',
        card: threeSBoard,
        to: aS,
        index: 2,
        x: 0,
        y: 0,
      })

      game = apply(game, 'p1', joinAction!, 3000)
      expect(game.board).toHaveLength(1)
      expect(game.board[0]!.cards).toEqual([aS, twoS, threeSBoard, fourS, fiveS])
      expect(isMeld(game.board[0]!.cards)).toBe(true)
    })

    it('splits A2345 at 3♠ then plays duplicate 3♠ from hand onto A♠2♠', () => {
      const initialBoard: Group[] = [
        { x: 200, y: 120, cards: [aS, twoS, threeSBoard, fourS, fiveS] },
      ]
      let game = makeGame(initialBoard, [threeSHand, cardId(9, 2)])

      // Split via click/tap helper position
      const pos = findOpenSplitPosition(game.board, game.board[0]!, 2)
      expect(pos.x).toBeGreaterThanOrEqual(0)
      expect(pos.x).toBeLessThanOrEqual(MAX_BOARD_X)

      game = apply(
        game,
        'p1',
        { type: 'move', card: threeSBoard, to: null, index: 0, x: pos.x, y: pos.y },
        2000,
      )
      expect(game.board[0]!.cards).toEqual([aS, twoS])

      // Drag duplicate 3♠ from hand onto [A♠, 2♠] bottom card
      const playAction = resolveHandPlayDrop(game.board, threeSHand, 235, 120 + 90)
      expect(playAction).toEqual({
        type: 'play',
        card: threeSHand,
        to: aS,
        index: 2,
      })

      game = apply(game, 'p1', playAction!, 3000)
      expect(game.board[0]!.cards).toEqual([aS, twoS, threeSHand])
      expect(game.board[1]!.cards).toEqual([threeSBoard, fourS, fiveS])
      expect(game.hands.p1).not.toContain(threeSHand)
      expect(game.active).toBe('p2') // Turn advanced!
    })
  })

  describe('deliberate insertion (prepend / middle / append) and 13-card runs', () => {
    it('distinguishes prepend (0), middle (1), and append (2) on a 2-card group', () => {
      const group: Group = { x: 100, y: 100, cards: [cardId(2, 0), cardId(3, 0)] }
      expect(computeInsertionIndex(group, 95)).toBe(0) // above top edge
      expect(computeInsertionIndex(group, 113)).toBe(0) // center of top card strip
      expect(computeInsertionIndex(group, 130)).toBe(1) // seam between card 0 and card 1
      expect(computeInsertionIndex(group, 175)).toBe(2) // lower body of bottom card
      expect(computeInsertionIndex(group, 230)).toBe(2) // below bottom edge
    })

    it('supports prepend and append on a single-card group', () => {
      const group: Group = { x: 100, y: 100, cards: [cardId(5, 1)] }
      expect(computeInsertionIndex(group, 115)).toBe(0)
      expect(computeInsertionIndex(group, 160)).toBe(1)
    })

    it('computes exact insertion indices and line positions for a 13-card run', () => {
      const runCards = Array.from({ length: 13 }, (_, i) => cardId(i + 1, 1))
      const runGroup: Group = { x: 40, y: 60, cards: runCards }

      expect(groupHeight(13)).toBe(CARD_HEIGHT + 12 * CARD_STEP)
      expect(computeInsertionIndex(runGroup, 65)).toBe(0)
      expect(insertionLineY(13, 0)).toBe(0)

      for (let i = 1; i <= 12; i++) {
        const boundaryY = runGroup.y + i * CARD_STEP
        expect(computeInsertionIndex(runGroup, boundaryY + 4)).toBe(i)
        expect(insertionLineY(13, i)).toBe(i * CARD_STEP)
      }

      expect(computeInsertionIndex(runGroup, runGroup.y + 12 * CARD_STEP + 50)).toBe(13)
      expect(insertionLineY(13, 13)).toBe(groupHeight(13))
    })

    it('returns null when hand card is dropped on empty board space', () => {
      const board: Group[] = [{ x: 100, y: 100, cards: [cardId(2, 0), cardId(3, 0), cardId(4, 0)] }]
      expect(resolveHandPlayDrop(board, cardId(5, 0), 500, 300)).toBeNull()
    })

    it('cancels accidental micro-drag on same group and allows deliberate upward reorder', () => {
      const g: Group = { x: 200, y: 100, cards: [cardId(1, 0), cardId(2, 0), cardId(3, 0)] }
      const board = [g]

      // Whole group barely moved -> no-op
      expect(
        resolveBoardDragDrop({
          board,
          sourceGroupId: g.cards[0]!,
          cardId: g.cards[0]!,
          cardIndex: 0,
          pointerX: 220,
          pointerY: 112,
          dropTopLeftX: 203,
          dropTopLeftY: 102,
        }),
      ).toBeNull()

      // Suffix barely moved -> no-op
      expect(
        resolveBoardDragDrop({
          board,
          sourceGroupId: g.cards[0]!,
          cardId: g.cards[2]!,
          cardIndex: 2,
          pointerX: 225,
          pointerY: 100 + 2 * CARD_STEP + 20,
          dropTopLeftX: 208,
          dropTopLeftY: 100 + 2 * CARD_STEP + 5,
        }),
      ).toBeNull()

      // Suffix deliberately dragged above top card of same group -> same-group reorder at index 0
      expect(
        resolveBoardDragDrop({
          board,
          sourceGroupId: g.cards[0]!,
          cardId: g.cards[2]!,
          cardIndex: 2,
          pointerX: 235,
          pointerY: 105,
          dropTopLeftX: 200,
          dropTopLeftY: 96,
        }),
      ).toEqual({
        type: 'move',
        card: g.cards[2]!,
        to: g.cards[0]!,
        index: 0,
        x: 0,
        y: 0,
      })
    })
  })

  describe('20+ stacks scaling, hit-testing, clamping, and vertical expansion', () => {
    const twentyStacks: Group[] = Array.from({ length: 22 }, (_, i) => ({
      x: (i % 11) * 115 + 20,
      y: Math.floor(i / 11) * 260 + 20,
      cards: [cardId(1, i % 4, i % 3), cardId(2, i % 4, i % 3), cardId(3, i % 4, i % 3)],
    }))

    it('finds closest target group with forgiving halo padding and excludes source group', () => {
      const target = twentyStacks[5]!
      // Hit 12px outside right edge of stack 5 -> still catches stack 5
      const hit = findDropTargetGroup(twentyStacks, target.x + 70 + 12, target.y + 40)
      expect(hit?.groupId).toBe(target.cards[0])

      // Excluding stack 5 ignores it cleanly
      const excluded = findDropTargetGroup(twentyStacks, target.x + 35, target.y + 40, {
        excludeGroupId: target.cards[0],
      })
      expect(excluded).toBeNull()
    })

    it('finds non-overlapping open split space within x 0..1290 on crowded boards', () => {
      const pos = findOpenSplitPosition(twentyStacks, twentyStacks[0]!, 1)
      expect(pos.x).toBeGreaterThanOrEqual(0)
      expect(pos.x).toBeLessThanOrEqual(MAX_BOARD_X)
      expect(pos.y).toBeGreaterThanOrEqual(0)
    })

    it('scales logical 1360 width cleanly and expands logical height beyond 500 when needed', () => {
      expect(computeBoardScale(BOARD_WIDTH)).toBe(1)
      expect(computeBoardScale(680)).toBe(0.5)
      expect(computeBoardScale(320)).toBe(0.48) // clamped minimum scale on tiny screens

      const mapped = clientToBoard(250, 150, { left: 100, top: 50, width: 680 })
      expect(mapped.x).toBeCloseTo(300, 4)
      expect(mapped.y).toBeCloseTo(200, 4)

      expect(clampBoardPosition(-40, -10)).toEqual({ x: 0, y: 0 })
      expect(clampBoardPosition(1500, 100)).toEqual({ x: MAX_BOARD_X, y: 100 })

      expect(computeBoardLogicalHeight([])).toBe(BOARD_MIN_HEIGHT)
      const tallRun: Group = {
        x: 40,
        y: 220,
        cards: Array.from({ length: 13 }, (_, i) => cardId(i + 1, 0)),
      }
      expect(computeBoardLogicalHeight([tallRun])).toBe(220 + groupHeight(13) + 48)
    })
  })

  describe('hand synchronization, manual reorder, Rank/Suit sort, and multiselect', () => {
    it('syncs server hand while preserving local manual order and appending drawn cards', () => {
      const c1 = cardId(10, 0)
      const c2 = cardId(2, 1)
      const c3 = cardId(7, 3)
      const cDrawn = cardId(13, 2)

      // Player manually arranged [c3, c1, c2]; then played c1 and drew cDrawn
      const synced = syncHandOrder([c3, c1, c2], [c2, c3, cDrawn])
      expect(synced).toEqual([c3, c2, cDrawn])
    })

    it('sorts deterministically by Rank and by Suit (spades, hearts, clubs, diamonds)', () => {
      const hand = [
        cardId(7, 3),
        cardId(1, 0),
        cardId(7, 0),
        cardId(13, 2),
        cardId(2, 1),
        cardId(7, 1),
      ]

      const byRank = sortHandByRank(hand)
      expect(byRank.map((id) => [rank(id), suit(id)])).toEqual([
        [1, 0],
        [2, 1],
        [7, 0],
        [7, 1],
        [7, 3],
        [13, 2],
      ])

      const bySuit = sortHandBySuit(hand)
      expect(bySuit.map((id) => [suit(id), rank(id)])).toEqual([
        [0, 1],
        [0, 7],
        [1, 2],
        [1, 7],
        [2, 13],
        [3, 7],
      ])
    })

    it('reorders cards cleanly and computes responsive layout & reorder target index', () => {
      const hand = [10, 20, 30, 40]
      expect(reorderHand(hand, 0, 2)).toEqual([20, 30, 10, 40])
      expect(reorderHand(hand, 3, 1)).toEqual([10, 40, 20, 30])
      expect(reorderHand(hand, 1, 1)).toEqual([10, 20, 30, 40])

      const layout = computeHandLayout(12, 1280, 150)
      expect(layout.cardWidth).toBeGreaterThanOrEqual(68)
      expect(layout.startX).toBeGreaterThanOrEqual(0)
      expect(computeHandReorderIndex(layout.startX + layout.cardWidth / 2, 12, layout)).toBe(0)
      expect(
        computeHandReorderIndex(layout.startX + 5 * layout.step + layout.cardWidth / 2, 12, layout),
      ).toBe(5)

      // Narrow screen with 20 cards still fits without negative startX
      const crowded = computeHandLayout(20, 500, 120)
      expect(crowded.startX).toBe(0)
      expect(crowded.step).toBeGreaterThanOrEqual(22)
    })

    it('toggles multiselect cleanly', () => {
      let sel: number[] = []
      sel = toggleHandSelection(sel, 5)
      sel = toggleHandSelection(sel, 18)
      sel = toggleHandSelection(sel, 31)
      expect(sel).toEqual([5, 18, 31])
      sel = toggleHandSelection(sel, 18)
      expect(sel).toEqual([5, 31])
    })
  })

  describe('timer, overtime warning, skipAt, and control enablement', () => {
    it('computes countdown, low time, strong overtime warnings, and disconnect skipAt using clockOffset', () => {
      const room = makeRoomView({
        timer: { seconds: 30, mode: 'warning' },
        game: { deadline: 50_000, skipAt: null },
      })

      // Normal countdown (25s left)
      const normal = computeTimerState(room.game!, room.timer, 25_000)
      expect(normal.visible).toBe(true)
      expect(normal.level).toBe('normal')
      expect(normal.strongWarning).toBe(false)
      expect(normal.label).toBe('0:25')

      // Low time (8s left)
      const low = computeTimerState(room.game!, room.timer, 42_000)
      expect(low.level).toBe('low')
      expect(low.strongWarning).toBe(false)
      expect(low.label).toBe('0:08')

      // Overtime (+12s past deadline) -> strong nonblocking warning in warning mode
      const overtime = computeTimerState(room.game!, room.timer, 62_000)
      expect(overtime.isOvertime).toBe(true)
      expect(overtime.strongWarning).toBe(true)
      expect(overtime.level).toBe('overtime')
      expect(overtime.label).toBe('Overtime +0:12')

      // Display mode overtime does not trigger strongWarning alert
      const displayOvertime = computeTimerState(
        room.game!,
        { seconds: 30, mode: 'display' },
        62_000,
      )
      expect(displayOvertime.isOvertime).toBe(true)
      expect(displayOvertime.strongWarning).toBe(false)

      // Off mode hides deadline timer, but still surfaces disconnect skipAt countdown
      const offWithSkip = computeTimerState(
        { ...room.game!, skipAt: 80_000 },
        { seconds: 30, mode: 'off' },
        50_000,
      )
      expect(offWithSkip.visible).toBe(true)
      expect(offWithSkip.label).toBe('')
      expect(offWithSkip.skipLabel).toBe('Skipping in 0:30')
    })

    it('enforces legal/active enablement for Draw 1, Undo, Reset turn, and 3-card Play', () => {
      const validSet = [cardId(7, 0), cardId(7, 1), cardId(7, 2)]
      const invalidThree = [cardId(7, 0), cardId(8, 1), cardId(12, 2)]

      // Active turn, clean valid board, 3 valid hand cards selected
      const activeValid = getControlsState(makeRoomView(), false, validSet, isMeld)
      expect(activeValid).toEqual({
        isMyTurn: true,
        canManipulate: true,
        canDraw: true,
        canUndo: false,
        canReset: false,
        canPlayMeld: true,
        showPlayMeld: true,
      })

      // Invalid 3-card selection disables Play
      const badMeld = getControlsState(makeRoomView(), false, invalidThree, isMeld)
      expect(badMeld.showPlayMeld).toBe(true)
      expect(badMeld.canPlayMeld).toBe(false)

      // Invalid board disables Draw 1 and Play, while Undo/Reset stay enabled when dirty
      const invalidBoard = getControlsState(
        makeRoomView({ game: { valid: false, dirty: true, canUndo: true } }),
        false,
        validSet,
        isMeld,
      )
      expect(invalidBoard.canDraw).toBe(false)
      expect(invalidBoard.canPlayMeld).toBe(false)
      expect(invalidBoard.canUndo).toBe(true)
      expect(invalidBoard.canReset).toBe(true)

      // Dirty but valid board still allows Draw 1 (matching game-engine) and Reset/Undo
      const dirtyValidBoard = getControlsState(
        makeRoomView({ game: { valid: true, dirty: true, canUndo: true } }),
        false,
        [],
        isMeld,
      )
      expect(dirtyValidBoard.canDraw).toBe(true)
      expect(dirtyValidBoard.canUndo).toBe(true)
      expect(dirtyValidBoard.canReset).toBe(true)

      // Inactive turn or pending disables all table actions
      const notMyTurn = getControlsState(
        makeRoomView({ game: { active: 'p2', canUndo: true, dirty: true } }),
        false,
        validSet,
        isMeld,
      )
      expect(notMyTurn.canManipulate).toBe(false)
      expect(notMyTurn.canDraw).toBe(false)
      expect(notMyTurn.canUndo).toBe(false)
      expect(notMyTurn.canReset).toBe(false)
      expect(notMyTurn.canPlayMeld).toBe(false)

      const pendingState = getControlsState(makeRoomView(), true, validSet, isMeld)
      expect(pendingState.canManipulate).toBe(false)
      expect(pendingState.canDraw).toBe(false)
      expect(pendingState.canPlayMeld).toBe(false)
    })
  })
})
