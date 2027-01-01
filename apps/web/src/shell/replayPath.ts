export type Point = { x: number; y: number }
export type Box = Point & { width: number; height: number }

const EPS = 1e-6
const TARGET_STEP = 14
const MAX_SAMPLES = 96

const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

const finitePoint = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y)

function sampleQuadratic(from: Point, control: Point, to: Point, steps: number): Point[] {
  const pts: Point[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    pts.push({
      x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    })
  }
  return pts
}

function resampleUniform(points: Point[]): Point[] {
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
  return uniform
}

// Compute a smooth, always-valid glide path above stationary cards.
// Moving cards travel on an elevated drag layer and never dissolve or teleport.
export function replayPath(
  from: Point,
  to: Point,
  bounds?: Box,
): Point[] {
  if (!finitePoint(from) || !finitePoint(to)) {
    if (finitePoint(to)) return [{ x: to.x, y: to.y }]
    if (finitePoint(from)) return [{ x: from.x, y: from.y }]
    return []
  }

  const start = { x: from.x, y: from.y }
  const end = { x: to.x, y: to.y }
  const distance = dist(start, end)
  if (distance <= EPS) return [start]

  const dx = end.x - start.x
  const dy = end.y - start.y
  const midX = (start.x + end.x) / 2
  const midY = (start.y + end.y) / 2

  let controlX = midX
  let controlY = midY

  // Apply a subtle natural drag arc for non-trivial travel distances.
  if (distance > 20) {
    if (Math.abs(dx) >= Math.abs(dy)) {
      const lift = Math.min(24, distance * 0.08)
      controlY = midY - lift
      if (bounds && Number.isFinite(bounds.y) && controlY < bounds.y) {
        controlY = midY + lift
      }
    } else {
      const bow = Math.min(18, distance * 0.06)
      const center =
        bounds && Number.isFinite(bounds.x) && Number.isFinite(bounds.width)
          ? bounds.x + bounds.width / 2
          : midX
      const dir = midX >= center ? -1 : 1
      controlX = midX + dir * bow
    }
  }

  const dense = sampleQuadratic(start, { x: controlX, y: controlY }, end, 32)
  return resampleUniform(dense)
}
