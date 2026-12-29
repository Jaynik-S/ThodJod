export type Point = { x: number; y: number }
export type Box = Point & { width: number; height: number }

type Rect = { left: number; right: number; top: number; bottom: number }

const EPS = 1e-6
const PADDING_TIERS = [10, 4, 0]
const SMOOTH_MARGIN = 16
const TARGET_STEP = 12
const MAX_SAMPLES = 128

const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

const finitePoint = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y)

const inDomain = (p: Point, d: Rect) =>
  p.x >= d.left - EPS && p.x <= d.right + EPS && p.y >= d.top - EPS && p.y <= d.bottom + EPS

function pointBlocked(p: Point, rects: Rect[]) {
  return rects.some(
    (r) => p.x > r.left + EPS && p.x < r.right - EPS && p.y > r.top + EPS && p.y < r.bottom - EPS,
  )
}

function expandObstacles(
  obstacles: Box[],
  size: { width: number; height: number },
  pad: number,
  domain: Rect,
): Rect[] {
  const rects: Rect[] = []
  for (const o of obstacles) {
    if (
      !Number.isFinite(o.x) ||
      !Number.isFinite(o.y) ||
      !Number.isFinite(o.width) ||
      !Number.isFinite(o.height) ||
      o.width <= 0 ||
      o.height <= 0
    ) {
      continue
    }
    const r: Rect = {
      left: o.x - size.width - pad,
      right: o.x + o.width + pad,
      top: o.y - size.height - pad,
      bottom: o.y + o.height + pad,
    }
    if (
      r.right <= domain.left + EPS ||
      r.left >= domain.right - EPS ||
      r.bottom <= domain.top + EPS ||
      r.top >= domain.bottom - EPS
    ) {
      continue
    }
    rects.push(r)
  }
  return rects
}

function segmentHitsRect(a: Point, b: Point, r: Rect) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  let tMin = 0
  let tMax = 1

  if (dx === 0) {
    if (a.x <= r.left + EPS || a.x >= r.right - EPS) return false
  } else {
    const t1 = (r.left - a.x) / dx
    const t2 = (r.right - a.x) / dx
    tMin = Math.max(tMin, Math.min(t1, t2))
    tMax = Math.min(tMax, Math.max(t1, t2))
  }

  if (dy === 0) {
    if (a.y <= r.top + EPS || a.y >= r.bottom - EPS) return false
  } else {
    const t1 = (r.top - a.y) / dy
    const t2 = (r.bottom - a.y) / dy
    tMin = Math.max(tMin, Math.min(t1, t2))
    tMax = Math.min(tMax, Math.max(t1, t2))
  }

  if (tMax <= tMin) return false
  const t = (tMin + tMax) / 2
  const mx = a.x + dx * t
  const my = a.y + dy * t
  return mx > r.left + EPS && mx < r.right - EPS && my > r.top + EPS && my < r.bottom - EPS
}

function segmentClear(a: Point, b: Point, rects: Rect[]) {
  return !rects.some((r) => segmentHitsRect(a, b, r))
}

function pathClear(points: Point[], rects: Rect[]) {
  for (let i = 1; i < points.length; i++) {
    if (!segmentClear(points[i - 1], points[i], rects)) return false
  }
  return true
}

function pathLength(points: Point[]) {
  let total = 0
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i])
  return total
}

function simplifyCollinear(points: Point[]) {
  if (points.length <= 2) return points
  const out: Point[] = [points[0]]
  for (let i = 1; i < points.length - 1; i++) {
    const a = out[out.length - 1]
    const b = points[i]
    const c = points[i + 1]
    const cross = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))
    const scale = Math.max(1, dist(a, c))
    if (cross > EPS * scale) out.push(b)
  }
  out.push(points[points.length - 1])
  return out
}

function addUniqueNode(nodes: Point[], candidate: Point) {
  for (const n of nodes) {
    if (Math.abs(n.x - candidate.x) <= EPS && Math.abs(n.y - candidate.y) <= EPS) return
  }
  nodes.push(candidate)
}

// Shortest Euclidean path in configuration space via lazy visibility-graph A*.
// For axis-aligned forbidden rectangles in a rectangular domain, reflex corners
// of free space are always unblocked corners of individual forbidden rects.
function shortestPath(from: Point, to: Point, rects: Rect[], domain: Rect): Point[] | null {
  if (pointBlocked(from, rects) || pointBlocked(to, rects)) return null
  if (segmentClear(from, to, rects)) return [from, to]

  const nodes: Point[] = [from, to]
  for (const r of rects) {
    const corners: Point[] = [
      { x: r.left, y: r.top },
      { x: r.right, y: r.top },
      { x: r.right, y: r.bottom },
      { x: r.left, y: r.bottom },
    ]
    for (const c of corners) {
      if (inDomain(c, domain) && !pointBlocked(c, rects)) addUniqueNode(nodes, c)
    }
  }

  const count = nodes.length
  const gScore = new Float64Array(count).fill(Infinity)
  const fScore = new Float64Array(count).fill(Infinity)
  const cameFrom = new Int32Array(count).fill(-1)
  const closed = new Uint8Array(count)
  const open: number[] = [0]
  gScore[0] = 0
  fScore[0] = dist(from, to)

  while (open.length > 0) {
    let bestPos = 0
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestPos]]) bestPos = i
    }
    const current = open[bestPos]
    if (current === 1) {
      const reversed: Point[] = []
      for (let idx = current; idx !== -1; idx = cameFrom[idx]) reversed.push(nodes[idx])
      return simplifyCollinear(reversed.reverse())
    }
    open.splice(bestPos, 1)
    if (closed[current]) continue
    closed[current] = 1

    const a = nodes[current]
    for (let next = 0; next < count; next++) {
      if (closed[next] || next === current) continue
      const b = nodes[next]
      const tentative = gScore[current] + dist(a, b)
      if (tentative + EPS >= gScore[next]) continue
      if (!segmentClear(a, b, rects)) continue
      cameFrom[next] = current
      gScore[next] = tentative
      fScore[next] = tentative + dist(b, to)
      if (!open.includes(next)) open.push(next)
    }
  }

  return null
}

function smoothCorners(points: Point[], rects: Rect[], maxRadius: number): Point[] {
  if (points.length <= 2 || maxRadius <= EPS) return points
  const out: Point[] = [points[0]]

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]
    const curr = points[i]
    const next = points[i + 1]
    const lenIn = dist(prev, curr)
    const lenOut = dist(curr, next)
    if (lenIn <= EPS || lenOut <= EPS) continue

    const inX = (curr.x - prev.x) / lenIn
    const inY = (curr.y - prev.y) / lenIn
    const outX = (next.x - curr.x) / lenOut
    const outY = (next.y - curr.y) / lenOut
    if (inX * outX + inY * outY > 0.998) {
      out.push(curr)
      continue
    }

    let trim = Math.min(0.45 * lenIn, 0.45 * lenOut, maxRadius)
    let arc: Point[] | null = null
    for (let attempt = 0; attempt < 4 && trim > 1; attempt++) {
      const qStart = { x: curr.x - inX * trim, y: curr.y - inY * trim }
      const qEnd = { x: curr.x + outX * trim, y: curr.y + outY * trim }
      const steps = Math.max(4, Math.min(16, Math.ceil((trim * 2) / 10)))
      const candidate: Point[] = []
      for (let s = 0; s <= steps; s++) {
        const u = s / steps
        const v = 1 - u
        candidate.push({
          x: v * v * qStart.x + 2 * v * u * curr.x + u * u * qEnd.x,
          y: v * v * qStart.y + 2 * v * u * curr.y + u * u * qEnd.y,
        })
      }
      if (pathClear(candidate, rects)) {
        arc = candidate
        break
      }
      trim *= 0.5
    }

    if (arc) out.push(...arc)
    else out.push(curr)
  }

  out.push(points[points.length - 1])
  return out
}

function resampleUniform(points: Point[], rects: Rect[]): Point[] {
  const start = { x: points[0].x, y: points[0].y }
  const end = { x: points[points.length - 1].x, y: points[points.length - 1].y }
  const cum: number[] = [0]
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + dist(points[i - 1], points[i]))
  }
  const total = cum[cum.length - 1]
  if (total <= EPS) return [start]

  const count = Math.max(2, Math.min(MAX_SAMPLES, Math.ceil(total / TARGET_STEP)))
  const uniform: Point[] = [start]
  let seg = 1
  for (let k = 1; k < count; k++) {
    const target = (total * k) / count
    while (seg < cum.length - 1 && cum[seg] < target) seg++
    const span = cum[seg] - cum[seg - 1]
    const t = span <= EPS ? 0 : (target - cum[seg - 1]) / span
    const a = points[seg - 1]
    const b = points[seg]
    uniform.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  }
  uniform.push(end)
  if (pathClear(uniform, rects)) return uniform

  // Fallback preserves exact corner vertices when a tight turn could not be
  // rounded, keeping every segment strictly inside the valid path.
  const stepLen = total / count
  const safe: Point[] = [start]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const len = cum[i] - cum[i - 1]
    if (len <= EPS) continue
    const pieces = Math.max(1, Math.round(len / stepLen))
    for (let s = 1; s < pieces; s++) {
      const t = s / pieces
      safe.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    }
    safe.push({ x: b.x, y: b.y })
  }
  safe[safe.length - 1] = end
  return safe
}

export function replayPath(
  from: Point,
  to: Point,
  size: { width: number; height: number },
  obstacles: Box[],
  bounds: Box,
): Point[] | null {
  if (
    !finitePoint(from) ||
    !finitePoint(to) ||
    !Number.isFinite(size.width) ||
    !Number.isFinite(size.height) ||
    size.width < 0 ||
    size.height < 0 ||
    !Number.isFinite(bounds.x) ||
    !Number.isFinite(bounds.y) ||
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height) ||
    bounds.width < 0 ||
    bounds.height < 0
  ) {
    return null
  }

  const domain: Rect = {
    left: bounds.x,
    right: bounds.x + bounds.width - size.width,
    top: bounds.y,
    bottom: bounds.y + bounds.height - size.height,
  }
  if (domain.left > domain.right + EPS || domain.top > domain.bottom + EPS) return null
  if (!inDomain(from, domain) || !inDomain(to, domain)) return null

  const start = { x: from.x, y: from.y }
  const end = { x: to.x, y: to.y }
  const maxRadius = Math.min(size.width, size.height)

  for (const pad of PADDING_TIERS) {
    const rects = expandObstacles(obstacles, size, pad, domain)
    if (pointBlocked(start, rects) || pointBlocked(end, rects)) continue

    if (dist(start, end) <= EPS) return [start]
    if (segmentClear(start, end, rects)) return resampleUniform([start, end], rects)

    const base = shortestPath(start, end, rects, domain)
    if (!base) continue

    // Try a slightly wider clearance so corner fillets curve comfortably around
    // obstacles without cutting back into the required breathing room.
    const wideRects = expandObstacles(obstacles, size, pad + SMOOTH_MARGIN, domain)
    const wide = shortestPath(start, end, wideRects, domain)
    const chosen = wide && pathLength(wide) <= pathLength(base) * 1.2 + 40 ? wide : base
    const smoothed = smoothCorners(chosen, rects, maxRadius)
    return resampleUniform(smoothed, rects)
  }

  return null
}
