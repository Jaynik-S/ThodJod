import { expect, it } from 'vitest'
import { marqueeSelection, selectionDelta } from './boardSelection'
import { clientToBoard, MAX_BOARD_X, MAX_BOARD_Y } from './model'

const board = [
  { x: 20, y: 45, cards: [0, 1, 2] },
  { x: 200, y: 100, cards: [3] },
  { x: 310, y: 300, cards: [4, 5] },
]

it('includes edge contact with the last card of a stack and the corner of a singleton', () => {
  const a = { x: 90, y: 193 }
  const b = { x: 200, y: 180 }
  const selection = marqueeSelection(board, a, b)
  expect(selection.ids).toEqual(new Set([0, 3]))
  expect(marqueeSelection(board, b, a)).toEqual(selection)
  expect(marqueeSelection(board, { x: 91, y: 193 }, { x: 199, y: 180 }).ids.size).toBe(0)
})

it('uses the live scaled board rectangle after scrolling and clamps all stacks together', () => {
  const start = clientToBoard(50, 60, { left: -50, top: -40, width: 680 })
  const end = clientToBoard(55, 75, { left: -60, top: -80, width: 680 })
  expect(selectionDelta(board, start, end)).toEqual({ dx: 30, dy: 110 })
  expect(selectionDelta(board, start, { x: -1, y: -1 })).toEqual({ dx: -20, dy: -45 })
  expect(selectionDelta(board, start, { x: 4000, y: 40000 })).toEqual({
    dx: MAX_BOARD_X - 310,
    dy: MAX_BOARD_Y - 300,
  })
})
