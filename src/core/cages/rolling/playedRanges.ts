import type { CageOutline } from './CageOutline'
import type { HandWindow } from './HandWindow'
import type { PlannerNote } from './PlannerNote'

const endOf = (note: PlannerNote) => Math.max(note.endTick, note.startTick + 1)

/**
 * The keys one hand plays over each stretch of a time grid (milestone 11.5, review round 5,
 * the carve-out): for stretch `i` (`ticks[i]` to `ticks[i + 1]`), the lowest to highest key it
 * holds down there (until it lets go). Where it holds nothing inside one of its outlines, its
 * nearest notes in that outline before and after, together: a hand between two notes still
 * owns the keys it just played and is about to play. Null outside its outlines.
 */
export function playedRanges(
  notes: readonly PlannerNote[],
  outlines: readonly CageOutline[],
  until: (note: PlannerNote) => number,
  ticks: readonly number[],
): (HandWindow | null)[] {
  const n = Math.max(0, ticks.length - 1)
  const sorted = notes
    .map((note) => ({
      key: note.midi,
      start: note.startTick,
      end: Math.min(endOf(note), until(note)),
    }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start)
  const ordered = [...outlines].sort((a, b) => a.start - b.start)
  const sounding: (HandWindow | null)[] = []
  const outlineOf: number[] = []
  let next = 0
  let active: typeof sorted = []
  let o = 0
  for (let i = 0; i < n; i++) {
    const x = ticks[i] as number
    const y = ticks[i + 1] as number
    while (next < sorted.length && (sorted[next] as (typeof sorted)[number]).start < y) {
      active.push(sorted[next] as (typeof sorted)[number])
      next++
    }
    active = active.filter((s) => s.end > x)
    sounding.push(
      active.length === 0
        ? null
        : {
            lo: Math.min(...active.map((s) => s.key)),
            hi: Math.max(...active.map((s) => s.key)),
          },
    )
    const middle = (x + y) / 2
    while (o < ordered.length && (ordered[o] as CageOutline).end <= middle) o++
    const at = ordered[o]
    outlineOf.push(at !== undefined && at.start <= middle ? o : -1)
  }
  // Silent stretches inside an outline take its nearest notes either side.
  const before: (HandWindow | null)[] = []
  let last: HandWindow | null = null
  for (let i = 0; i < n; i++) {
    if (i > 0 && outlineOf[i] !== outlineOf[i - 1]) last = null
    if (sounding[i] !== null) last = sounding[i] as HandWindow
    before.push(last)
  }
  const out: (HandWindow | null)[] = Array.from({ length: n }, () => null)
  let coming: HandWindow | null = null
  for (let i = n - 1; i >= 0; i--) {
    if (i < n - 1 && outlineOf[i] !== outlineOf[i + 1]) coming = null
    if (sounding[i] !== null) coming = sounding[i] as HandWindow
    if (outlineOf[i] === -1) continue
    const a = before[i] ?? null
    const b = coming
    out[i] =
      sounding[i] ??
      (a === null ? b : b === null ? a : { lo: Math.min(a.lo, b.lo), hi: Math.max(a.hi, b.hi) })
  }
  return out
}
