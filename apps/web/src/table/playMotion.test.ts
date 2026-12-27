import { describe, expect, it } from 'vitest'
import { livePlay, revealDelta } from './playMotion'

function snapshot(version: number, cards: number[]) {
  return {
    code: 'TABLE',
    me: 'a',
    version,
    game: {
      active: version % 2 ? 'a' : 'b',
      turn: version,
      board: cards.length ? [{ x: 40, y: 60, cards }] : [],
    },
  }
}

describe('live plays', () => {
  const empty = snapshot(1, [])
  const trio = snapshot(2, [0, 1, 2])
  const single = snapshot(3, [0, 1, 2, 55])

  it('attributes the first trio and next single to the previous active seat', () => {
    expect(livePlay(empty, trio)).toEqual({ player: 'a', cards: [0, 1, 2] })
    expect(livePlay(trio, single)).toEqual({ player: 'b', cards: [55] })
  })

  it('ignores initial sync, deals, duplicate snapshots, gaps and room changes', () => {
    expect(livePlay(null, trio)).toBeNull()
    expect(livePlay({ ...empty, game: null }, trio)).toBeNull()
    expect(livePlay(trio, trio)).toBeNull()
    expect(livePlay(trio, { ...single, version: 5 })).toBeNull()
    expect(livePlay(trio, { ...single, code: 'OTHER' })).toBeNull()
  })

  it('ignores a draw, reordered cards, and board edits within a turn', () => {
    expect(livePlay(trio, snapshot(3, [0, 1, 2]))).toBeNull()
    expect(livePlay(trio, snapshot(3, [2, 1, 0]))).toBeNull()
    expect(livePlay(trio, { ...single, game: { ...single.game, turn: 2 } })).toBeNull()
  })
})

it('reveals the nearest clipped edge without recentering visible cards', () => {
  expect(revealDelta(5, 85, 100)).toBe(0)
  expect(revealDelta(-10.2, 30, 100)).toBe(-11)
  expect(revealDelta(80, 115.2, 100)).toBe(16)
  expect(revealDelta(500, 550, 100)).toBe(450)
  expect(revealDelta(-10, 150, 100)).toBe(0)
})
