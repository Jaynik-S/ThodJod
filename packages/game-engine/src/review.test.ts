import { expect, it } from 'vitest'
import { analyzeDraw } from './review.js'
import { validBoard, isMeld, sortMeld } from './meld.js'

function options(stacks: number[][], hand: number[]) {
  const board = stacks.map((cards, i) => ({ cards, x: 80 * (i % 16), y: Math.floor(i / 16) * 240 }))
  expect(validBoard(board)).toBe(true)
  const draw = { turn: 12, auto: false, hand, board }
  const before = structuredClone(draw)
  const result = analyzeDraw(draw)?.options ?? []
  expect(draw).toEqual(before)
  for (const o of result) {
    const after = [...board.filter((_, i) => !o.changed.includes(i)), ...o.replacements]
    expect(validBoard(after)).toBe(true)
    expect(after.flatMap((g) => g.cards).sort()).toEqual([...stacks.flat(), ...o.cards].sort())
    expect(o.highlight.sort()).toEqual(
      hand.filter((c) => o.cards.some((id) => id % 52 === c % 52)).sort(),
    )
  }
  return result
}

it('counts each face or trio once, highlights every copy, and ranks intact boards first', () => {
  const result = options(
    [
      [1, 2, 3],
      [13, 14, 15],
    ],
    [0, 52, 104, 4, 56, 16, 68, 29, 42],
  )
  expect(result.map((o) => o.cards)).toEqual([[16, 29, 42], [0], [4], [16]])
  expect(result[1].highlight).toHaveLength(3)
  expect(result[1].replacements).toEqual([{ cards: [0, 1, 2, 3], x: 0, y: 0 }])
  expect(options([], [3, 16, 29, 42])).toHaveLength(4)
})
it('uses Ace at either end but never in the middle', () => {
  expect(options([], [0, 1, 2, 11, 12]).map((o) => o.cards)).toEqual([
    [0, 1, 2],
    [11, 12, 0],
  ])
  expect(options([[9, 10, 11, 12]], [0])).toHaveLength(1)
  expect(options([[1, 2, 3]], [0])).toHaveLength(1)
  expect(options([[11, 12, 0]], [1])).toEqual([])
  expect(options([], [12, 0, 1])).toEqual([])
})
it('rejects impossible plays, repeated suits and insufficient copies', () => {
  expect(
    options(
      [
        [0, 1, 2],
        [8, 21, 34],
      ],
      [52, 60, 112, 17],
    ),
  ).toEqual([])
  expect(
    options(
      [
        [0, 1, 2],
        [13, 14, 15],
        [26, 27, 28],
      ],
      [52],
    ),
  ).toEqual([])
})
it('splits a long run and takes an endpoint from another, preserving an unrelated stack', () => {
  const [o] = options(
    [
      [0, 1, 2, 3, 4, 5, 6],
      [29, 30, 31, 32],
      [46, 47, 48],
    ],
    [16],
  )
  expect(o.changed.sort()).toEqual([0, 1])
  expect(o.replacements.map((g) => g.cards)).toContainEqual([3, 16, 29])
})
it('requires two four-sets and a run to change, using distinct physical eights', () => {
  const [o] = options(
    [
      [113, 126, 139, 152],
      [110, 111, 60],
      [122, 135, 148, 109],
      [26, 27, 28],
    ],
    [7],
  )
  expect(o.changed).toEqual([0, 1, 2])
  expect(o.replacements.map((g) => g.cards)).toEqual(
    expect.arrayContaining([
      [109, 110, 7],
      [111, 60, 113],
    ]),
  )
})
it('handles three parallel copies without duplicating a physical card', () => {
  const stacks = [
    [0, 1, 2],
    [52, 53, 54],
    [104, 105, 106],
    [13, 14, 15],
    [26, 27, 28],
  ]
  expect(options(stacks, [39])[0].changed).toHaveLength(3)
})

// Independent physical-card oracle for small boards: enumerate every subset
// containing the first card, then partition the rest without using templates.
function possible(cards: number[]): boolean {
  if (!cards.length) return true
  for (let mask = 1; mask < 1 << cards.length; mask += 2) {
    const group = cards.filter((_, i) => mask & (1 << i))
    if (isMeld(sortMeld(group)) && possible(cards.filter((_, i) => !(mask & (1 << i))))) return true
  }
  return false
}
it('agrees with exhaustive physical partitions for all available single faces', () => {
  const stacks = [
    [0, 1, 2],
    [13, 14, 15],
    [26, 27, 28],
  ]
  const hand = Array.from({ length: 52 }, (_, i) => i + 52)
  const actual = options(stacks, hand)
    .filter((o) => o.cards.length === 1)
    .map((o) => o.cards[0])
  expect(actual).toEqual(hand.filter((c) => possible([...stacks.flat(), c])))
})
it('solves a 120-card board with three decks and multiple nontrivial rearrangements', () => {
  const stacks = Array.from({ length: 3 }, (_, d) =>
    Array.from({ length: 10 }, (_, r) => Array.from({ length: 4 }, (_, s) => 52 * d + 13 * s + r)),
  ).flat()
  const start = performance.now()
  const result = options(stacks, [10, 11, 12, 23, 24, 25, 36, 37, 38, 49, 50, 51])
  expect(result.filter((o) => o.cards.length === 1).map((o) => o.cards[0])).toEqual([
    10, 23, 36, 49,
  ])
  expect(performance.now() - start).toBeLessThan(5000)
}, 10000)

it('finds the minimum three-stack shuffle on a 123-card board through the integer model', () => {
  const stacks = [0, 52, 104].flatMap((deck) => [
    // Each deck contributes three A–2–3 runs and all four-suit sets from 5 to Q.
    ...[0, 13, 26].map((s) => [0, 1, 2].map((r) => deck + s + r)),
    ...Array.from({ length: 8 }, (_, i) => [0, 13, 26, 39].map((s) => deck + s + 4 + i)),
  ])
  const result = options(stacks, [39, 91, 143])
  expect(result).toHaveLength(1)
  expect(result[0].changed).toHaveLength(3)
  expect(result[0].highlight).toHaveLength(3)
  expect(result[0].replacements.map((g) => g.cards.length).sort()).toEqual([3, 3, 4])
}, 5000)
