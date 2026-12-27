import { randomUUID } from 'node:crypto'
import { commandSchema } from '@thodjod/shared'
import { expect, it } from 'vitest'
import { apply, assertConservation, autoDraw, skip, startGame } from './index.js'
import { MAX_X, MAX_Y, TOTAL_CARDS } from './types.js'

const game = startGame(['A', 'B'], 42, 0)
const actor = game.active!
const cards = game.pile.splice(0, 7)
game.board = [
  { x: 20, y: 100, cards: cards.slice(0, 4) },
  { x: 500, y: 30, cards: cards.slice(4) },
]
game.turnStart = structuredClone(game.board)
const split = apply(
  game,
  actor,
  { type: 'move', card: cards[3], to: null, index: 0, x: 200, y: 50 },
  1,
)
const move = { type: 'moveGroups' as const, groupIds: [cards[3], cards[0]], dx: 100, dy: -50 }

it('translates complete stacks and loose cards in one reversible draft edit', () => {
  const before = structuredClone(split)
  const moved = apply(split, actor, move, 2)
  expect(split).toEqual(before)
  expect(moved).toEqual({
    ...split,
    board: [
      { x: 120, y: 50, cards: cards.slice(0, 3) },
      split.board[1],
      { x: 300, y: 0, cards: [cards[3]] },
    ],
    undo: [...split.undo, split.board],
  })
  assertConservation(moved)
  expect(apply(moved, actor, { type: 'undo' }, 3)).toEqual(split)
  expect(apply(moved, actor, { type: 'reset' }, 3)).toEqual(game)
  expect(skip(moved, 3)).toEqual(skip(game, 3))
  expect(autoDraw(moved, 3)).toEqual(autoDraw(game, 3))
})

it('rejects the entire selection on a stale head, duplicate, illegal delta or wrong seat', () => {
  const before = structuredClone(split)
  for (const overrides of [
    { groupIds: [] },
    { groupIds: [cards[0], cards[0]] },
    { groupIds: [cards[0], cards[1]] },
    { groupIds: [cards[0], game.pile[0]] },
    { dx: -21 },
    { dx: MAX_X - 199 },
    { dy: -51 },
    { dy: MAX_Y - 99 },
    { dx: NaN },
    { dy: Infinity },
    { dx: 0, dy: 0 },
  ]) {
    expect(() => apply(split, actor, { ...move, ...overrides }, 2)).toThrow()
    expect(split).toEqual(before)
  }
  expect(() => apply(split, actor === 'A' ? 'B' : 'A', move, 2)).toThrow('Not your turn')
})

it('fits every stack in one Socket.IO command and bounds its wire format', () => {
  const groupIds = Array.from({ length: TOTAL_CARDS }, (_, i) => i)
  const action = { ...move, groupIds, dx: MAX_X, dy: MAX_Y }
  const command = { id: randomUUID(), version: Number.MAX_SAFE_INTEGER, action }
  expect(commandSchema.parse(command)).toEqual(command)
  expect(Buffer.byteLength('421' + JSON.stringify(['command', command]))).toBeLessThan(4096)
  for (const bad of [
    { groupIds: [] },
    { groupIds: [...groupIds, 0] },
    { groupIds: [156] },
    { to: 3 },
    { dy: MAX_Y + 1 },
  ]) {
    expect(commandSchema.safeParse({ ...command, action: { ...action, ...bad } }).success).toBe(
      false,
    )
  }
  const board = groupIds.map((id) => ({ x: 0, y: 0, cards: [id] }))
  const result = apply({ ...game, board, hands: { A: [], B: [] }, pile: [] }, actor, action, 1)
  expect(result.board).toEqual(board.map((g) => ({ ...g, x: MAX_X, y: MAX_Y })))
  assertConservation(result)
})
