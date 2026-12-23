import type { CageOutline } from './CageOutline'
import type { OutlinePoint } from './OutlinePoint'

/** A slope shorter than this part of a beat is drawn as a step (review round 6, point 3). */
export const SHORTEST_SLOPE_BEATS = 1 / 32

/**
 * Steps, not slivers (milestone 11.5, review round 6, point 3a–b): an edge line shorter than
 * SHORTEST_SLOPE_BEATS (a note ending a tick before the next begins leaves a cell a tick long,
 * and its slopes a fraction of a tick) becomes a step, at whichever end keeps the edge out, so
 * no note is cut. Drawn, such a near-flat slope has no border of its own and the slices either
 * side don't border the step; as a step, the step is bordered.
 */
export function stepShortSlopes(outline: CageOutline, beat: (tick: number) => number): CageOutline {
  const lo = step(outline.lo, beat, 1)
  const hi = step(outline.hi, beat, -1)
  return lo === outline.lo && hi === outline.hi ? outline : { ...outline, lo, hi }
}

/**
 * One edge; `inward` is the direction that narrows the outline (+1 for the low edge: up). A
 * short slope from p to q becomes the outer of the two values over its time and a step at the
 * end that keeps it: q's value from p's tick when q is outer, else p's value up to q's tick.
 */
function step(
  edge: readonly OutlinePoint[],
  beat: (tick: number) => number,
  inward: 1 | -1,
): readonly OutlinePoint[] {
  const out: OutlinePoint[] = []
  let changed = false
  for (let i = 0; i < edge.length; i++) {
    const q = edge[i] as OutlinePoint
    const p = out[out.length - 1]
    const length = p === undefined ? 0 : q.tick - p.tick
    if (
      p === undefined ||
      length <= 0 ||
      length >= beat(p.tick) * SHORTEST_SLOPE_BEATS ||
      p.key === q.key
    ) {
      out.push(q)
      continue
    }
    changed = true
    if ((q.key - p.key) * inward < 0) out.push({ tick: p.tick, key: q.key }, q)
    else out.push({ tick: q.tick, key: p.key }, q)
  }
  return changed ? out : edge
}
