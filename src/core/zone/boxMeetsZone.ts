import type { ProtectedZone, ScreenPoint } from './ProtectedZone'

interface Box {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

/** Touching edges don't count: a box may sit right on the zone's border. */
const EPSILON = 0.5

function corners(box: Box): ScreenPoint[] {
  return [
    { x: box.left, y: box.top },
    { x: box.right, y: box.top },
    { x: box.right, y: box.bottom },
    { x: box.left, y: box.bottom },
  ]
}

function project(points: readonly ScreenPoint[], axis: ScreenPoint): [number, number] {
  let min = Infinity
  let max = -Infinity
  for (const p of points) {
    const d = p.x * axis.x + p.y * axis.y
    min = Math.min(min, d)
    max = Math.max(max, d)
  }
  return [min, max]
}

/** Separating-axis test for two convex polygons. */
function polygonsMeet(a: readonly ScreenPoint[], b: readonly ScreenPoint[]): boolean {
  for (const shape of [a, b]) {
    for (let i = 0; i < shape.length; i++) {
      const p = shape[i] as ScreenPoint
      const q = shape[(i + 1) % shape.length] as ScreenPoint
      const length = Math.hypot(q.x - p.x, q.y - p.y)
      if (length === 0) continue
      const axis = { x: (p.y - q.y) / length, y: (q.x - p.x) / length }
      const [aMin, aMax] = project(a, axis)
      const [bMin, bMax] = project(b, axis)
      if (aMax - EPSILON <= bMin || bMax - EPSILON <= aMin) return false
    }
  }
  return true
}

/** Whether a screen box (e.g. a toast's bounding rect) crosses the protected zone. */
export function boxMeetsZone(box: Box, zone: ProtectedZone): boolean {
  if (box.right <= box.left || box.bottom <= box.top) return false
  const rect = corners(box)
  return polygonsMeet(rect, zone.highway) || polygonsMeet(rect, corners(zone.keyboard))
}
