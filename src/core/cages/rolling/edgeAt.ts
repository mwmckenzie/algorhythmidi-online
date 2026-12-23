import type { OutlinePoint } from './OutlinePoint'

/**
 * An outline edge's key at `tick`, on the line through its points (milestone 11.5). Where the
 * edge steps (two points at one tick), `after` takes the value just after the step, else the
 * value just before. Beyond the ends: the nearest end.
 */
export function edgeAt(edge: readonly OutlinePoint[], tick: number, after = false): number {
  const n = edge.length
  if (n === 0) return NaN
  const first = edge[0] as OutlinePoint
  const last = edge[n - 1] as OutlinePoint
  if (tick < first.tick) return first.key
  if (tick > last.tick) return last.key
  // The first point at the tick or beyond it (after: the last point at the tick).
  let i = 0
  while (i < n - 1 && (edge[i] as OutlinePoint).tick < tick) i++
  if (after) while (i < n - 1 && (edge[i + 1] as OutlinePoint).tick === tick) i++
  const b = edge[i] as OutlinePoint
  if (b.tick === tick || i === 0) return b.key
  const a = edge[i - 1] as OutlinePoint
  return a.key + ((b.key - a.key) * (tick - a.tick)) / (b.tick - a.tick)
}
