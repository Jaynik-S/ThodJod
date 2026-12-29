import { describe, expect, it } from 'vitest'
import { replayPath, type Box, type Point } from './replayPath'

const EPS = 1e-6

function overlaps(a: Box, b: Box) {
  return (
    a.x < b.x + b.width - EPS &&
    a.x + a.width > b.x + EPS &&
    a.y < b.y + b.height - EPS &&
    a.y + a.height > b.y + EPS
  )
}

function segmentClearOfObstacles(
  a: Point,
  b: Point,
  size: { width: number; height: number },
  obstacles: Box[],
  bounds: Box,
  pad = 0,
) {
  const steps = 40
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = a.x + (b.x - a.x) * t
    const y = a.y + (b.y - a.y) * t
    if (
      x < bounds.x - EPS ||
      y < bounds.y - EPS ||
      x + size.width > bounds.x + bounds.width + EPS ||
      y + size.height > bounds.y + bounds.height + EPS
    ) {
      throw new Error(`Sample (${x}, ${y}) exits bounds`)
    }
    const box: Box = { x, y, width: size.width, height: size.height }
    for (const o of obstacles) {
      const padded: Box = {
        x: o.x - pad,
        y: o.y - pad,
        width: o.width + pad * 2,
        height: o.height + pad * 2,
      }
      if (overlaps(box, padded)) {
        throw new Error(`Sample (${x}, ${y}) violates obstacle (${o.x}, ${o.y}) with pad ${pad}`)
      }
    }
  }
}

function assertValidPath(
  path: Point[] | null,
  from: Point,
  to: Point,
  size: { width: number; height: number },
  obstacles: Box[],
  bounds: Box,
  pad = 0,
) {
  expect(path).not.toBeNull()
  const pts = path!
  expect(pts.length).toBeGreaterThanOrEqual(1)
  expect(pts[0]).toEqual(from)
  expect(pts[pts.length - 1]).toEqual(to)
  for (let i = 1; i < pts.length; i++) {
    segmentClearOfObstacles(pts[i - 1], pts[i], size, obstacles, bounds, pad)
  }
  if (pts.length >= 2) {
    const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y))
    const avg = lens.reduce((s, l) => s + l, 0) / lens.length
    for (const l of lens) {
      expect(l).toBeGreaterThan(0)
      expect(l).toBeLessThanOrEqual(avg * 1.5 + 1)
    }
  }
  return pts
}

describe('replayPath', () => {
  it('returns a direct uniformly sampled path when unobstructed', () => {
    const bounds: Box = { x: 0, y: 0, width: 680, height: 418 }
    const size = { width: 70, height: 175 }
    const from = { x: 172, y: 181 }
    const to = { x: 376, y: 58 }
    const obstacles: Box[] = [
      { x: 48, y: 61, width: 70, height: 148 },
      { x: 552, y: 165, width: 70, height: 175 },
    ]

    const pts = assertValidPath(
      replayPath(from, to, size, obstacles, bounds),
      from,
      to,
      size,
      obstacles,
      bounds,
      10,
    )
    // All samples stay on the straight line from start to end.
    const dx = to.x - from.x
    const dy = to.y - from.y
    const len = Math.hypot(dx, dy)
    for (const p of pts) {
      const cross = Math.abs((p.x - from.x) * dy - (p.y - from.y) * dx) / len
      expect(cross).toBeLessThan(1e-6)
    }
  })

  it('arcs smoothly below the intervening hearts stack in the Transfer mockup', () => {
    const bounds: Box = { x: 0, y: 0, width: 680, height: 418 }
    const size = { width: 70, height: 94 }
    const from = { x: 102, y: 171 }
    const to = { x: 508, y: 171 }
    const hearts: Box = { x: 305, y: 48, width: 70, height: 148 }

    const pts = assertValidPath(
      replayPath(from, to, size, [hearts], bounds),
      from,
      to,
      size,
      [hearts],
      bounds,
      10,
    )

    const maxY = Math.max(...pts.map((p) => p.y))
    expect(maxY).toBeGreaterThanOrEqual(hearts.y + hearts.height + 10)
    // Smooth cornering avoids an abrupt jump straight to the obstacle corner.
    expect(pts.length).toBeGreaterThan(20)
    const mid = pts[Math.floor(pts.length / 2)]
    expect(mid.y).toBeGreaterThanOrEqual(hearts.y + hearts.height + 10)
    // Verify it is deterministic.
    expect(replayPath(from, to, size, [hearts], bounds)).toEqual(pts)
  })

  it('returns a single-point path for a stationary valid move', () => {
    const bounds: Box = { x: 0, y: 0, width: 400, height: 300 }
    const size = { width: 70, height: 94 }
    const pos = { x: 100, y: 100 }
    const obstacles: Box[] = [{ x: 250, y: 100, width: 70, height: 94 }]

    const pts = assertValidPath(
      replayPath(pos, pos, size, obstacles, bounds),
      pos,
      pos,
      size,
      obstacles,
      bounds,
      10,
    )
    expect(pts).toEqual([pos])
  })

  it('routes through a narrow corridor near the edge while respecting full group bounds', () => {
    const bounds: Box = { x: 20, y: 10, width: 500, height: 220 }
    const size = { width: 60, height: 80 }
    const from = { x: 30, y: 20 }
    const to = { x: 450, y: 20 }
    // Blocks everywhere from top down to y=144, leaving a 86px strip at bottom (80px tall + 6px gap).
    const obstacle: Box = { x: 180, y: 10, width: 120, height: 134 }

    const pts = assertValidPath(
      replayPath(from, to, size, [obstacle], bounds),
      from,
      to,
      size,
      [obstacle],
      bounds,
      0,
    )
    expect(pts.some((p) => p.y >= 144 - EPS)).toBe(true)
  })

  it('navigates a crowded layout with 50 obstacles cleanly and quickly', () => {
    const bounds: Box = { x: 0, y: 0, width: 1200, height: 800 }
    const size = { width: 40, height: 50 }
    const from = { x: 20, y: 370 }
    const to = { x: 1120, y: 370 }
    const obstacles: Box[] = []
    for (let col = 0; col < 10; col++) {
      for (let row = 0; row < 5; row++) {
        obstacles.push({
          x: 120 + col * 96,
          y: 40 + row * 145 + (col % 2 === 0 ? 0 : 25),
          width: 44,
          height: 60,
        })
      }
    }
    expect(obstacles).toHaveLength(50)

    const t0 = performance.now()
    const path = replayPath(from, to, size, obstacles, bounds)
    const elapsed = performance.now() - t0

    assertValidPath(path, from, to, size, obstacles, bounds, 4)
    expect(elapsed).toBeLessThan(200)
  })

  it('returns null when blocked, out of bounds, or start/end overlaps an obstacle', () => {
    const bounds: Box = { x: 0, y: 0, width: 500, height: 300 }
    const size = { width: 70, height: 94 }
    const from = { x: 40, y: 100 }
    const to = { x: 380, y: 100 }

    // Full vertical wall blocks the stack.
    expect(
      replayPath(from, to, size, [{ x: 200, y: 0, width: 60, height: 300 }], bounds),
    ).toBeNull()

    // Start overlaps obstacle.
    expect(
      replayPath(from, to, size, [{ x: 80, y: 120, width: 70, height: 94 }], bounds),
    ).toBeNull()

    // End overlaps obstacle.
    expect(
      replayPath(from, to, size, [{ x: 360, y: 120, width: 70, height: 94 }], bounds),
    ).toBeNull()

    // Moving group extends past right edge at destination.
    expect(replayPath(from, { x: 440, y: 100 }, size, [], bounds)).toBeNull()

    // Moving stack larger than bounds.
    expect(
      replayPath({ x: 0, y: 0 }, { x: 0, y: 0 }, { width: 600, height: 94 }, [], bounds),
    ).toBeNull()

    // Gap strictly narrower than moving height.
    expect(
      replayPath(
        from,
        to,
        size,
        [
          { x: 200, y: 0, width: 80, height: 110 },
          { x: 200, y: 190, width: 80, height: 110 },
        ],
        bounds,
      ),
    ).toBeNull()
  })

  it('handles non-zero bounds origin and avoids brushing a wide obstacle along a direct line', () => {
    const bounds: Box = { x: -100, y: 50, width: 600, height: 300 }
    const size = { width: 50, height: 60 }
    const from = { x: -60, y: 150 }
    const to = { x: 400, y: 150 }
    // Sits 3px below the top edge of the moving box — clear with 0 pad, but should detour with breathing room.
    const obstacle: Box = { x: 150, y: 213, width: 100, height: 80 }

    const pts = assertValidPath(
      replayPath(from, to, size, [obstacle], bounds),
      from,
      to,
      size,
      [obstacle],
      bounds,
      10,
    )
    expect(Math.min(...pts.map((p) => p.y))).toBeLessThan(from.y)
  })
})
