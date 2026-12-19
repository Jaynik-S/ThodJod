import { randomFillSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { rank, suit } from '@thodjod/shared'
import { startGame } from './index.js'

describe('three standard decks', () => {
  it.each([2, 3, 4, 5, 6, 7, 8])(
    'deals three distinct copies of all 52 faces with %i players',
    (count) => {
      const players = Array.from({ length: count }, (_, i) => String(i))
      const entropy = [
        0,
        42,
        -999,
        randomFillSync(new Uint32Array(156)),
        new Uint32Array(156),
        new Uint32Array(156).fill(0xffffffff),
        Uint32Array.from({ length: 156 }, (_, i) => (i % 2 ? 0 : 0xffffffff)),
      ]
      for (const seed of entropy) {
        const game = startGame(players, seed, 1000)
        expect(players).toContain(game.active)
        expect(game.board).toEqual([])
        for (const id of players) expect(game.hands[id]).toHaveLength(12)
        expect(game.pile).toHaveLength(156 - 12 * count)
        const cards = [...Object.values(game.hands).flat(), ...game.pile]
        expect(cards).toHaveLength(156)
        expect(new Set(cards).size).toBe(156)
        for (let s = 0; s < 4; s++) {
          for (let r = 1; r <= 13; r++) {
            const face = cards.filter((id) => suit(id) === s && rank(id) === r)
            const base = s * 13 + r - 1
            expect(face.sort((a, b) => a - b)).toEqual([base, base + 52, base + 104])
          }
        }
      }
    },
  )
  it('uses 155 swaps plus one random starting seat', () => {
    expect(() => startGame(['a', 'b'], new Uint32Array(155), 0)).toThrow(
      'Insufficient random input',
    )
    expect(startGame(['a', 'b'], 101, 0).pile).not.toEqual(startGame(['a', 'b'], 202, 0).pile)
  })
})
