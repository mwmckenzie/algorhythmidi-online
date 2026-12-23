import type { Hand } from '../../hands/Hand'
import type { CageOutline } from './CageOutline'
import { edgeAt } from './edgeAt'
import type { HandWindow } from './HandWindow'
import type { OutlinePoint } from './OutlinePoint'
import { OUTLINE_RULES } from './OUTLINE_RULES'
import type { PlannerNote } from './PlannerNote'
import { playedRanges } from './playedRanges'

const endOf = (note: PlannerNote) => Math.max(note.endTick, note.startTick + 1)
const EPSILON = 1e-6

/**
 * The carve-out (milestone 11.5, review round 5, rule 2): where both hands' outlines cover a
 * key at once, it belongs to the hand that plays it there. Stretch by stretch of time, each
 * hand's keys are those from its notes outwards (playedRanges: what it holds, or between notes
 * its nearest ones); the keys between the two hands' nearest notes are split at the middle of
 * the gap, and where the notes cross, each hand stops at its own furthest note, so only the
 * keys between crossing notes stay covered by both. Only keys both outlines cover change hands;
 * only ever in, and never past a hand's own notes (rule 1 wins). Holding wide, the minimum step
 * and spare room so stop at the other hand's cage. An edge may step where the other hand's notes change: a busy edge is better
 * than guessing which hand takes a key.
 */
export function carveOutlines(
  outlines: readonly CageOutline[],
  notes: Readonly<Record<Hand, readonly PlannerNote[]>>,
  until: (note: PlannerNote) => number,
  beat: (tick: number) => number,
): CageOutline[] {
  const right = outlines.filter((o) => o.hand === 'right')
  const left = outlines.filter((o) => o.hand === 'left')
  if (right.length === 0 || left.length === 0) return [...outlines]
  const ticks = [
    ...new Set(
      [
        ...outlines.flatMap((o) => [o.start, o.end, ...[...o.lo, ...o.hi].map((p) => p.tick)]),
        ...[...notes.right, ...notes.left].flatMap((n) => [
          n.startTick,
          Math.min(endOf(n), until(n)),
        ]),
      ].filter(Number.isFinite),
    ),
  ].sort((a, b) => a - b)
  const played = {
    right: playedRanges(notes.right, right, until, ticks),
    left: playedRanges(notes.left, left, until, ticks),
  }
  // Per stretch: the highest key each hand may take (as the lower hand) or the lowest (upper).
  const n = ticks.length - 1
  const stretches: (Stretch | null)[] = []
  const maxKey: Record<Hand, number[]> = { right: [], left: [] }
  const minKey: Record<Hand, number[]> = { right: [], left: [] }
  for (let i = 0; i < n; i++) {
    for (const hand of ['right', 'left'] as const) {
      maxKey[hand].push(Infinity)
      minKey[hand].push(-Infinity)
    }
    const r = played.right[i] ?? null
    const l = played.left[i] ?? null
    if (r === null || l === null) {
      stretches.push(null)
      continue
    }
    const [lower, upper]: [Hand, Hand] =
      l.hi < r.lo
        ? ['left', 'right']
        : r.hi < l.lo
          ? ['right', 'left']
          : centre(l) <= centre(r)
            ? ['left', 'right']
            : ['right', 'left']
    const low = played[lower][i] as HandWindow
    const high = played[upper][i] as HandWindow
    // Only keys both outlines cover change hands: where they don't overlap, nothing moves.
    const x = ticks[i] as number
    const y = ticks[i + 1] as number
    const lowTop = reach(lower === 'right' ? right : left, 'hi', x, y)
    const highBottom = reach(upper === 'right' ? right : left, 'lo', x, y)
    if (lowTop === null || highBottom === null || lowTop < highBottom) {
      stretches.push(null)
      continue
    }
    // A gap: the keys between go half to each hand (the lower hand takes the odd one out);
    // crossing notes: each hand stops at its own furthest note.
    const split = low.hi < high.lo ? low.hi + Math.ceil((high.lo - low.hi - 1) / 2) : null
    stretches.push({ lower, upper, low, high, split, lowTop, highBottom })
  }
  holdSplits(stretches, ticks, beat)
  stretches.forEach((st, i) => {
    if (st === null) return
    const { lower, upper, low, high, split, lowTop, highBottom } = st
    maxKey[lower][i] = Math.max(split ?? low.hi, highBottom - 1)
    minKey[upper][i] = Math.min(split === null ? high.lo : split + 1, lowTop + 1)
  })
  return outlines.map((o) => {
    const at = (i: number) => (ticks[i] as number) >= o.start && (ticks[i + 1] as number) <= o.end
    // Never so far that the outline closes: a bound stops at the other edge's whole key, so
    // every piece keeps at least one key (review round 6).
    const loBound = minKey[o.hand].map((v, i) =>
      at(i)
        ? Math.min(
            v,
            Math.floor(
              Math.min(
                edgeAt(o.hi, ticks[i] as number, true),
                edgeAt(o.hi, ticks[i + 1] as number),
              ) + EPSILON,
            ),
          )
        : -Infinity,
    )
    const hiBound = maxKey[o.hand].map((v, i) =>
      at(i)
        ? -Math.max(
            v,
            Math.ceil(
              Math.max(
                edgeAt(o.lo, ticks[i] as number, true),
                edgeAt(o.lo, ticks[i + 1] as number),
              ) - EPSILON,
            ),
          )
        : -Infinity,
    )
    const negate = (edge: readonly OutlinePoint[]) =>
      edge.map((p) => ({ tick: p.tick, key: -p.key }))
    return {
      ...o,
      lo: raise(o.lo, ticks, loBound, o.start, o.end),
      hi: negate(raise(negate(o.hi), ticks, hiBound, o.start, o.end)),
    }
  })
}

const centre = (w: HandWindow) => w.lo + w.hi

/** One stretch where the two outlines overlap: which hand is below, their keys, the split. */
interface Stretch {
  readonly lower: Hand
  readonly upper: Hand
  readonly low: HandWindow
  readonly high: HandWindow
  /** The lower hand's top key in a gap between the hands' notes; null where they cross. */
  split: number | null
  readonly lowTop: number
  readonly highBottom: number
}

/**
 * The carve holds its split point (review round 7, answer 3): a run of stretches with one split
 * shorter than OUTLINE_RULES.splitHoldBeats takes a neighbouring run's split, the one before
 * if it still lies between the hands' notes all through the run, else the one after. So the
 * meeting edge doesn't tooth with every note of the other hand, and since the split only
 * moves through keys neither hand plays, it adds no overlap.
 */
function holdSplits(
  stretches: (Stretch | null)[],
  ticks: readonly number[],
  beat: (tick: number) => number,
): void {
  const fits = (v: number, from: number, to: number) => {
    for (let i = from; i < to; i++) {
      const st = stretches[i] as Stretch
      if (!(st.low.hi <= v && v < st.high.lo)) return false
    }
    return true
  }
  for (let changed = true; changed;) {
    changed = false
    // Runs of one split, among stretches in a gap with the same lower hand.
    const runs: { from: number; to: number; value: number; lower: Hand }[] = []
    for (let i = 0; i < stretches.length; i++) {
      const st = stretches[i]
      const last = runs[runs.length - 1]
      if (st === null || st === undefined || st.split === null) continue
      const before = stretches[i - 1]
      const joined =
        last !== undefined &&
        last.to === i &&
        before !== null &&
        before !== undefined &&
        before.lower === st.lower
      if (joined && last.value === st.split) last.to = i + 1
      else runs.push({ from: i, to: i + 1, value: st.split, lower: st.lower })
    }
    for (let k = 0; k < runs.length; k++) {
      const run = runs[k] as (typeof runs)[number]
      const start = ticks[run.from] as number
      const length = (ticks[run.to] as number) - start
      if (length >= beat(start) * OUTLINE_RULES.splitHoldBeats) continue
      const touching = (other: (typeof runs)[number] | undefined) =>
        other !== undefined && (other.to === run.from || other.from === run.to) ? other : undefined
      const options = [touching(runs[k - 1]), touching(runs[k + 1])].filter(
        // Only a different split of the same lower hand: the run then joins its neighbour, so
        // every change leaves one run fewer and the loop ends (a same-valued neighbour of the
        // other lower hand once made it spin for ever).
        (o): o is (typeof runs)[number] =>
          o !== undefined &&
          o.lower === run.lower &&
          o.value !== run.value &&
          fits(o.value, run.from, run.to),
      )
      const pick = options[0]
      if (pick === undefined) continue
      for (let i = run.from; i < run.to; i++) (stretches[i] as Stretch).split = pick.value
      changed = true
      break
    }
  }
}

/**
 * How far one hand's outline reaches over a stretch, before any carving: its highest top
 * (`hi`) or lowest bottom (`lo`) at the stretch's ends (edges are straight within it).
 */
function reach(
  outlines: readonly CageOutline[],
  side: 'lo' | 'hi',
  x: number,
  y: number,
): number | null {
  const o = outlines.find((c) => c.start <= x && y <= c.end)
  if (o === undefined) return null
  const a = edgeAt(o[side], x, true)
  const b = edgeAt(o[side], y)
  // The keys it touches: a sloped edge part-way across a key touches that key.
  return side === 'hi' ? Math.ceil(Math.max(a, b) - EPSILON) : Math.floor(Math.min(a, b) + EPSILON)
}

/**
 * A low edge raised to a bound per stretch of `ticks` (-Infinity: none) from `from` to `to`:
 * the larger of the two, exact on sloped lines, stepping where the bound changes.
 */
function raise(
  edge: readonly OutlinePoint[],
  ticks: readonly number[],
  bound: readonly number[],
  from: number,
  to: number,
): OutlinePoint[] {
  if (!bound.some((b) => b > -Infinity)) return [...edge]
  const out: OutlinePoint[] = []
  const push = (tick: number, key: number) => {
    const last = out[out.length - 1]
    if (last === undefined || last.tick !== tick || last.key !== key) out.push({ tick, key })
  }
  for (let i = 0; i + 1 < ticks.length; i++) {
    const x = ticks[i] as number
    const y = ticks[i + 1] as number
    if (x < from || y > to) continue
    const ex = edgeAt(edge, x, true)
    const ey = edgeAt(edge, y)
    const b = bound[i] as number
    if (b <= Math.min(ex, ey)) {
      push(x, ex)
      push(y, ey)
    } else if (b >= Math.max(ex, ey)) {
      push(x, b)
      push(y, b)
    } else {
      // The line crosses the bound inside the stretch.
      const t = x + ((b - ex) / (ey - ex)) * (y - x)
      push(x, Math.max(ex, b))
      push(t, b)
      push(y, Math.max(ey, b))
    }
  }
  // Drop points in the middle of a straight line (the grid cuts lines that didn't change).
  const corners = out.filter((p, i) => {
    const a = out[i - 1]
    const c = out[i + 1]
    if (a === undefined || c === undefined || a.tick === p.tick || c.tick === p.tick) return true
    const line = a.key + ((c.key - a.key) * (p.tick - a.tick)) / (c.tick - a.tick)
    return Math.abs(line - p.key) > 1e-9
  })
  // Whole keys (review round 6: the carve splits at key boundaries), outwards: a corner cut
  // part-way along a slope never cuts a note (the line through whole keys below a line stays
  // below it).
  return corners.map((p) => ({ tick: p.tick, key: Math.floor(p.key + EPSILON) }))
}
