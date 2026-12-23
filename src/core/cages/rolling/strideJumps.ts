import { PIANO_HIGH } from '../PIANO_HIGH'
import { PIANO_LOW } from '../PIANO_LOW'
import type { HandWindow } from './HandWindow'
import type { OnsetGroup } from './OnsetGroup'
import type { RollingSettings } from './RollingSettings'

/** At least this many groups alternating (bass, chord, bass, chord) make a stride run. */
const RUN = 4

const clampKey = (midi: number) => Math.min(PIANO_HIGH, Math.max(PIANO_LOW, midi))

/**
 * Stride (milestone 11.5, review round 3): where a hand alternates sides on consecutive beats
 * (bass, chord, bass, chord), each pair wider than the maximum stretch (review round 5: within
 * it, one cage beats two moves; the comfortable span before), one of each pair a chord, and
 * either on keys of its own or reached for on the other side, it jumps; that's how stride is
 * played. The plan reaches there (a reach costs less than a move), so this gives each group of
 * such a run a position of its own, and the hand moves between them. A line of single notes (a
 * ground bass) isn't stride: it keeps its position and reaches.
 */
export function strideJumps(
  groups: readonly OnsetGroup[],
  windows: readonly HandWindow[],
  settings: RollingSettings,
): HandWindow[] {
  const out = [...windows]
  const range = (g: OnsetGroup) => {
    const keys = g.onsets.map((n) => clampKey(n.midi))
    return { low: Math.min(...keys), high: Math.max(...keys) }
  }
  /** Which side a group reaches out of its window: -1 below, +1 above, 0 neither or both. */
  const side = (g: OnsetGroup, w: HandWindow) => {
    const below = g.low < w.lo
    const above = g.high > w.hi
    return below === above ? 0 : below ? -1 : 1
  }
  /** +1 if group i+1 jumps up from group i, -1 down, 0 if the pair isn't a jump. */
  const jump = (i: number): number => {
    const a = groups[i]
    const b = groups[i + 1]
    if (a === undefined || b === undefined || b.sinceBeats > 1) return 0
    if (a.onsets.length < 2 && b.onsets.length < 2) return 0
    // A note held into the next group keeps the hand there: no jump while it sounds.
    if (b.held.length > 0) return 0
    const ra = range(a)
    const rb = range(b)
    const span = Math.max(ra.high, rb.high) - Math.min(ra.low, rb.low)
    // One cage within the stretch beats two moves (review round 5): only wider pairs jump.
    if (span <= settings.maxStretch) return 0
    if (rb.low > ra.high) return 1
    if (rb.high < ra.low) return -1
    // Overlapping keys (an octave bass under its chord): a jump when the plan reaches out on
    // one side for one and on the other side for the next.
    const sa = side(a, windows[i] as HandWindow)
    const sb = side(b, windows[i + 1] as HandWindow)
    return sa !== 0 && sb === -sa ? sb : 0
  }
  let i = 0
  while (i < groups.length - 1) {
    let j = i
    while (jump(j) !== 0 && (j === i || jump(j) === -jump(j - 1))) j++
    if (j - i + 1 >= RUN) {
      for (let k = i; k <= j; k++) {
        const { low, high } = range(groups[k] as OnsetGroup)
        const span = high - low
        const width = span > settings.comfortSpan ? span : Math.max(settings.minWidth, span)
        const lo = Math.min(
          PIANO_HIGH - width,
          Math.max(PIANO_LOW, low - Math.floor((width - span) / 2)),
        )
        out[k] = { lo, hi: lo + width }
      }
    }
    i = Math.max(i + 1, j)
  }
  return out
}
