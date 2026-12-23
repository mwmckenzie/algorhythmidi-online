import type { CageOutline } from './CageOutline'
import { edgeAt } from './edgeAt'
import type { OutlinePoint } from './OutlinePoint'
import type { PlannerNote } from './PlannerNote'

/**
 * Before a hand's first note, its backfilled cage is the cage it has at that note, held back to
 * the start (milestone 11.5, review round 9): the carve then splits it at the gap between the
 * hands' first notes like any other stretch. Without it the backfill keeps the planner's first
 * position, which may not reach the first notes (a rolled chord from the bass), and the carve,
 * which only trims, can't take it off the other hand's keys. Only the outline the first note is
 * in changes, and only before that note. Pure.
 */
export function anticipateFirstNotes(
  outlines: readonly CageOutline[],
  notes: readonly PlannerNote[],
): CageOutline[] {
  const first = notes.reduce((t, n) => Math.min(t, n.startTick), Infinity)
  return outlines.map((o) =>
    Number.isFinite(first) && o.start < first && first < o.end
      ? {
          ...o,
          // Rounded outwards when the edge is part-way along a slope there: the piece only grows.
          lo: held(o.lo, o.start, first, Math.floor(edgeAt(o.lo, first, true) + 1e-6)),
          hi: held(o.hi, o.start, first, Math.ceil(edgeAt(o.hi, first, true) - 1e-6)),
        }
      : o,
  )
}

/** An edge held at `key` from `start` to `at`, then as it was. */
function held(
  edge: readonly OutlinePoint[],
  start: number,
  at: number,
  key: number,
): OutlinePoint[] {
  return [{ tick: start, key }, { tick: at, key }, ...edge.filter((p) => p.tick > at)]
}
