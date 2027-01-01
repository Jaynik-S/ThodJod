import { describe, expect, it } from 'vitest'
import { replayPath, type Box, type Point } from './replayPath'

function assertSmoothPath(pts: Point[], from: Point, to: Point) {
  expect(pts.length).toBeGreaterThanOrEqual(1)
  expect(pts[0]).toEqual(from)
  expect(pts[pts.length - 1]).toEqual(to)
  for (const p of pts) {
    expect(Number.isFinite(p.x)).toBe(true)
    expect(Number.isFinite(p.y)).toBe(true)
  }
  if (pts.length >= 2) {
    const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y))
    const avg = lens.reduce((s, l) => s + l, 0) / lens.length
    for (const l of lens) {
      expect(l).toBeGreaterThan(0)
      expect(l).toBeLessThanOrEqual(avg * 1.5 + 1)
    }
  }
}

describe('replayPath', () => {
  it('returns a smooth uniformly sampled gliding path for horizontal moves', () => {
    const bounds: Box = { x: 0, y: 0, width: 680, height: 418 }
    const from = { x: 102, y: 171 }
    const to = { x: 508, y: 171 }

    const pts = replayPath(from, to, bounds)
    assertSmoothPath(pts, from, to)
    expect(pts.length).toBeGreaterThan(15)
    // Gentle upward arc for horizontal drag across the table.
    const mid = pts[Math.floor(pts.length / 2)]
    expect(mid.y).toBeLessThan(from.y)
    expect(mid.y).toBeGreaterThan(from.y - 25)
    // Deterministic across calls.
    expect(replayPath(from, to, bounds)).toEqual(pts)
  })

  it('keeps the arc inside bounds when moving near the top edge', () => {
    const bounds: Box = { x: 0, y: 100, width: 680, height: 400 }
    const from = { x: 80, y: 105 }
    const to = { x: 520, y: 105 }

    const pts = replayPath(from, to, bounds)
    assertSmoothPath(pts, from, to)
    expect(Math.min(...pts.map((p) => p.y))).toBeGreaterThanOrEqual(bounds.y)
  })

  it('returns a smooth path for vertical moves without blocking or returning null', () => {
    const bounds: Box = { x: 0, y: 0, width: 680, height: 500 }
    const from = { x: 240, y: 420 }
    const to = { x: 240, y: 80 }

    const pts = replayPath(from, to, bounds)
    assertSmoothPath(pts, from, to)
    expect(pts.length).toBeGreaterThan(10)
  })

  it('returns a single-point path for a stationary move', () => {
    const pos = { x: 120, y: 160 }
    expect(replayPath(pos, pos)).toEqual([pos])
  })

  it('handles very short moves cleanly', () => {
    const from = { x: 100, y: 100 }
    const to = { x: 110, y: 105 }
    const pts = replayPath(from, to)
    assertSmoothPath(pts, from, to)
  })

  it('handles non-finite coordinates defensively without throwing', () => {
    expect(replayPath({ x: Number.NaN, y: 0 }, { x: 10, y: 20 })).toEqual([{ x: 10, y: 20 }])
    expect(replayPath({ x: 5, y: 15 }, { x: Number.POSITIVE_INFINITY, y: 0 })).toEqual([
      { x: 5, y: 15 },
    ])
    expect(replayPath({ x: Number.NaN, y: 0 }, { x: Number.NaN, y: 0 })).toEqual([])
  })
})
