import { PIANO_HIGH } from '../PIANO_HIGH'
import { PIANO_LOW } from '../PIANO_LOW'
import type { CageSpan } from './CageSpan'
import type { PlannerNote } from './PlannerNote'

const clampKey = (midi: number) => Math.min(PIANO_HIGH, Math.max(PIANO_LOW, midi))
const endOf = (note: PlannerNote) => Math.max(note.endTick, note.startTick + 1)
/** Keys are whole numbers; this only absorbs rounding in sloped edges. */
const EPSILON = 1e-6

const keysAt = (s: CageSpan, t: number) => {
  const f = s.end === s.start ? 0 : (t - s.start) / (s.end - s.start)
  return {
    lo: s.lo + ((s.toLo ?? s.lo) - s.lo) * f,
    hi: s.hi + ((s.toHi ?? s.hi) - s.hi) * f,
  }
}

/**
 * The milestone's hard rule (review round 3): every note is inside its hand's drawn cage for
 * its whole duration. Returns the notes that aren't: some moment from the onset to `until` (when
 * the hand lets go: a pedal-held tail is drawn outside the cage by design, point 8) where no
 * span covers the key. `spans` are one hand's cage as drawn, ribbons included; edges are linear
 * within a span, so checking each piece of time at its ends is exact.
 */
export function notesOutsideCage<N extends PlannerNote>(
  notes: readonly N[],
  spans: readonly CageSpan[],
  until: (note: N) => number = () => Infinity,
): N[] {
  const sorted = [...spans].sort((a, b) => a.start - b.start)
  // The latest end so far, to stop scanning back early.
  const reach: number[] = []
  sorted.forEach((s, i) => reach.push(Math.max(s.end, reach[i - 1] ?? -Infinity)))
  const out: N[] = []
  for (const note of notes) {
    const key = clampKey(note.midi)
    const a = note.startTick
    const b = Math.min(endOf(note), until(note))
    if (b <= a) continue
    // Spans starting before b, scanned back while any could still reach past a.
    let hi = sorted.length
    let lo = 0
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if ((sorted[mid] as CageSpan).start < b) lo = mid + 1
      else hi = mid
    }
    const active: CageSpan[] = []
    for (let j = lo - 1; j >= 0 && (reach[j] as number) > a; j--) {
      const s = sorted[j] as CageSpan
      if (s.end > a) active.push(s)
    }
    const cuts = [
      ...new Set([a, b, ...active.flatMap((s) => [s.start, s.end]).filter((t) => t > a && t < b)]),
    ].sort((x, y) => x - y)
    const covered = cuts.every((x, i) => {
      const y = cuts[i + 1]
      if (y === undefined) return true
      return active.some((s) => {
        if (s.start > x || s.end < y) return false
        const at = [keysAt(s, x), keysAt(s, y)]
        return at.every((k) => k.lo - EPSILON <= key && key <= k.hi + EPSILON)
      })
    })
    if (!covered) out.push(note)
  }
  return out
}
