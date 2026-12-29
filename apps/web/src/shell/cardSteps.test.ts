import { expect, it } from 'vitest'
import fc from 'fast-check'
import type { TurnReplay } from '@thodjod/shared'
import { CARD_WIDTH, groupHeight } from '../table/model'
import { planSteps, reviewReplay } from './cardSteps'

const group = (x: number, ...cards: number[]) => ({ x, y: 50, cards })
function frames(replay: TurnReplay) {
  const original = structuredClone(replay)
  const { start, steps } = planSteps(replay)
  const ids = start.flatMap((g) => g.cards)
  for (const step of steps) {
    if (step.played) ids.push(...step.cards)
    expect(step.board.flatMap((g) => g.cards).sort()).toEqual(ids.sort())
    expect(
      step.board.some((g) =>
        g.cards.some(
          (id, i) => id === step.cards[0] && step.cards.every((c, j) => c === g.cards[i + j]),
        ),
      ),
    ).toBe(true)
    for (const [i, g] of step.board.entries()) {
      for (const h of step.board.slice(i + 1)) {
        expect(
          Math.abs(g.x - h.x) >= CARD_WIDTH ||
            g.y + groupHeight(g.cards.length) <= h.y ||
            h.y + groupHeight(h.cards.length) <= g.y,
        ).toBe(true)
      }
    }
  }
  expect(replay).toEqual(original)
  return { boards: steps.map((s) => s.board), cards: steps.map((s) => s.cards) }
}

it('preserves repeated accepted splits, merges and physical duplicate plays', () => {
  const start = [group(0, 0, 1, 2, 3, 4)]
  const split: TurnReplay['changes'][number] = {
    removed: [0],
    added: [
      [0, group(0, 0, 1)],
      [1, group(100, 2, 3, 4)],
    ],
  }
  const { boards, cards } = frames({
    start,
    changes: [
      split,
      { removed: [0, 1], added: [[0, start[0]]] },
      split,
      { removed: [0], added: [[0, group(0, 0, 1, 54)]] },
    ],
  })
  expect(cards).toEqual([[2, 3, 4], [2, 3, 4], [2, 3, 4], [54]])
  expect(boards[0]).toEqual([group(0, 0, 1), group(100, 2, 3, 4)])
  expect(boards[1]).toEqual(start)
  expect(boards.at(-1)).toEqual([group(0, 0, 1, 54), group(100, 2, 3, 4)])
})

it('clears the destination first when two selected stacks translate together', () => {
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
  expect(cards).toEqual([
    [52, 53, 54],
    [0, 1, 2],
  ])
  expect(boards[0]).toEqual([group(0, 0, 1, 2), group(200, 52, 53, 54)])
})

it('moves a dragged suffix upward as one, leaving displaced neighbours out of the step count', () => {
  const { cards } = frames({
    start: [group(0, 0, 1, 2, 3, 4)],
    changes: [{ removed: [0], added: [[0, group(0, 0, 2, 3, 4, 1)]] }],
  })
  expect(cards).toEqual([[2, 3, 4]])
})

it('keeps the original 3♠ and reserves headroom for the copy from hand in Miss Review', () => {
  const option = {
    changed: [0],
    cards: [54],
    highlight: [54],
    replacements: [group(0, 0, 1, 54), group(100, 2, 3, 4)],
  }
  const { boards, cards } = frames(reviewReplay([group(0, 0, 1, 2, 3, 4)], option))
  expect(cards).toEqual([[3, 4], [54]])
  expect(boards[0]).toContainEqual({ x: 100, y: 77, cards: [3, 4] })
  expect(boards[1]).toEqual([group(0, 0, 1, 2), group(100, 54, 3, 4)])
  expect(option.replacements[0].cards).toEqual([0, 1, 54])
})

it('exposes the sixes, builds a new column and adds the hand card last', () => {
  const still = group(500, 12, 25, 38)
  const start = [group(100, 15, 16, 17, 18, 19, 20, 21), group(300, 28, 29, 30, 31), still]
  const { cards, boards } = frames(
    reviewReplay(start, {
      changed: [1, 0],
      cards: [5],
      highlight: [5],
      replacements: [
        group(300, 5, 18, 31),
        group(100, 15, 16, 17),
        group(0, 19, 20, 21),
        group(200, 28, 29, 30),
      ],
    }),
  )
  expect(cards).toEqual([[19, 20, 21], [18], [31], [5]])
  expect(boards[1]).toContainEqual(group(200, 18))
  expect(boards[2]).toContainEqual(group(200, 18, 31))
  expect(boards[3]).toContainEqual(group(200, 18, 31, 5))
  for (const board of boards) {
    expect(board).toContainEqual(still)
    expect(board.some((g) => g.x === 300 && g.cards[0] === 28)).toBe(true)
  }
})

it('clears a foreign tail before attaching anything to its remaining card', () => {
  const start = [group(0, 0, 1, 2, 3), group(100, 29, 30, 31, 32)]
  const { boards, cards } = frames(
    reviewReplay(start, {
      changed: [0, 1],
      cards: [16],
      highlight: [16],
      replacements: [group(100, 3, 16, 29), group(0, 0, 1, 2), group(200, 30, 31, 32)],
    }),
  )
  expect(cards).toEqual([[30, 31, 32], [3], [16]])
  expect(boards[0]).toContainEqual(group(100, 29))
  expect(boards[1]).toContainEqual(group(100, 29, 3))
})

it('plays a trio in one step and leaves untouched stacks still', () => {
  const start = [group(0, 0, 1, 2)]
  const { cards, boards } = frames(
    reviewReplay(start, {
      changed: [],
      replacements: [group(90, 52, 53, 54)],
      cards: [52, 53, 54],
      highlight: [52, 53, 54],
    }),
  )
  expect(cards).toEqual([[52, 53, 54]])
  expect(boards).toEqual([[...start, group(90, 52, 53, 54)]])
})

it('breaks a position swap with a single safe staging move', () => {
  const { boards, cards } = frames({
    start: [group(0, 0, 1, 2), group(100, 3, 4, 5)],
    changes: [
      {
        removed: [0, 1],
        added: [
          [0, group(100, 0, 1, 2)],
          [1, group(0, 3, 4, 5)],
        ],
      },
    ],
  })
  expect(cards).toEqual([
    [0, 1, 2],
    [3, 4, 5],
    [0, 1, 2],
  ])
  expect(boards.at(-1)).toEqual([group(100, 0, 1, 2), group(0, 3, 4, 5)])
})

it('adjusts only a colliding recorded position and keeps future history indices usable', () => {
  const still = group(100, 0, 1, 2)
  const { boards } = frames({
    start: [still, group(200, 3, 4, 5)],
    changes: [
      { removed: [1], added: [[1, group(103, 3, 4, 5)]] },
      { removed: [1], added: [[1, group(300, 3, 4, 5)]] },
    ],
  })
  expect(boards[0]).toContainEqual(still)
  expect(boards.at(-1)).toEqual([still, group(300, 3, 4, 5)])
})

it('preserves arbitrary regroupings and never duplicates or loses a physical card', () => {
  const ids = Array.from({ length: 12 }, (_, i) => i)
  const groups = (a: number[]) =>
    [0, 1, 2, 3].map((i) => group(i * 100, ...a.slice(i * 3, i * 3 + 3)))
  fc.assert(
    fc.property(fc.shuffledSubarray(ids, { minLength: ids.length }), (a) => {
      const end = groups(a)
      const { boards } = frames({
        start: groups(ids),
        changes: [{ removed: [0, 1, 2, 3], added: end.map((g, i) => [i, g]) }],
      })
      expect(boards.at(-1) ?? groups(ids)).toEqual(end)
    }),
    { seed: 314 },
  )
})
