import { expect, it } from 'vitest'
import type { TurnReplay } from '@thodjod/shared'
import { moveCard, planSteps, reviewReplay } from './cardSteps'

const group = (x: number, ...cards: number[]) => ({ x, y: 50, cards })

function frames(replay: TurnReplay) {
  const original = structuredClone(replay)
  let board = replay.start
  const steps = planSteps(replay)
  const boards = steps.map((step) => {
    const ids = board.flatMap((g) => g.cards)
    if (step.played) ids.push(step.card)
    board = moveCard(board, step)
    expect(board.flatMap((g) => g.cards).sort()).toEqual(ids.sort())
    return board
  })
  expect(replay).toEqual(original)
  return { boards, cards: steps.map((s) => s.card) }
}

it('follows repeated splits, merges and a physical duplicate play in accepted order', () => {
  const start = [group(0, 0, 1, 2, 3, 4)]
  const { boards, cards } = frames({
    start,
    changes: [
      {
        removed: [0],
        added: [
          [0, group(0, 0, 1)],
          [1, group(100, 2, 3, 4)],
        ],
      },
      { removed: [0, 1], added: [[0, start[0]]] },
      {
        removed: [0],
        added: [
          [0, group(0, 0, 1, 54)],
          [1, group(100, 2, 3, 4)],
        ],
      },
    ],
  })
  expect(cards).toEqual([2, 3, 4, 2, 3, 4, 2, 3, 4, 54])
  expect(boards[0]).toEqual([group(0, 0, 1, 3, 4), group(100, 2)])
  expect(boards[5]).toEqual(start)
  expect(boards.at(-1)).toEqual([group(0, 0, 1, 54), group(100, 2, 3, 4)])
})

it('moves every physical card of two relocated stacks, including same-face copies', () => {
  const { boards, cards } = frames({
    start: [group(0, 0, 1, 2), group(100, 52, 53, 54)],
    changes: [
      {
        removed: [0, 1],
        added: [
          [0, group(100, 0, 1, 2)],
          [1, group(200, 52, 53, 54)],
        ],
      },
    ],
  })
  expect(cards).toEqual([0, 1, 2, 52, 53, 54])
  expect(boards[1]).toEqual([group(0, 2), group(100, 52, 53, 54), group(100, 0, 1)])
  expect(boards.at(-1)).toEqual([group(100, 0, 1, 2), group(200, 52, 53, 54)])
})

it('moves the dragged suffix upward without replaying displaced neighbours', () => {
  const { boards, cards } = frames({
    start: [group(0, 0, 1, 2, 3, 4)],
    changes: [{ removed: [0], added: [[0, group(0, 0, 2, 3, 4, 1)]] }],
  })
  expect(cards).toEqual([2, 3, 4])
  expect(boards[0]).toEqual([group(0, 0, 2, 1, 3, 4)])
})

it('builds a review destination before inserting a hand card in its middle', () => {
  const replacements = [group(50, 3, 16, 29), group(0, 0, 1, 2), group(100, 30, 31, 32)]
  const { boards, cards } = frames(
    reviewReplay([group(0, 0, 1, 2, 3), group(100, 29, 30, 31, 32)], {
      changed: [0, 1],
      replacements,
      cards: [16],
      highlight: [16],
    }),
  )
  expect(cards).toEqual([3, 29, 16])
  expect(boards[1]).toContainEqual(group(50, 3, 29))
  expect(boards[2]).toEqual(replacements)
})

it('deals trios individually and leaves untouched stacks alone', () => {
  const start = [group(0, 0, 1, 2)]
  const { boards } = frames(
    reviewReplay(start, {
      changed: [],
      replacements: [group(90, 52, 53, 54)],
      cards: [52, 53, 54],
      highlight: [52, 53, 54],
    }),
  )
  expect(boards).toEqual([
    [...start, group(90, 52)],
    [...start, group(90, 52, 53)],
    [...start, group(90, 52, 53, 54)],
  ])
})
