import type { Hand } from '../../hands/Hand'
import { PIANO_HIGH } from '../PIANO_HIGH'
import { PIANO_LOW } from '../PIANO_LOW'
import type { CageOutline } from './CageOutline'
import type { CageSpan } from './CageSpan'
import type { HandMove } from './HandMove'
import type { HandPosition } from './HandPosition'
import type { HandReach } from './HandReach'
import type { OutlinePoint } from './OutlinePoint'
import { OUTLINE_RULES } from './OUTLINE_RULES'
import type { PlannerNote } from './PlannerNote'

/*
 * The rules a rolling cage's outline follows (milestone 11.5, review round 5), in priority
 * order: when two conflict, the higher wins.
 *   1. Every note is inside its own hand's drawn cage (pedal-held tails excepted). Never broken.
 *   2. The hands overlap as little as possible (the carve-out, carveOutlines).
 *   3. The octave ceiling: no outline wider than the maximum stretch without a visible move;
 *      only notes that sound together wider than it can widen it.
 *   4. Calm: plateaus, hold wide, the minimum step (OUTLINE_RULES).
 */

const clampKey = (midi: number) => Math.min(PIANO_HIGH, Math.max(PIANO_LOW, midi))
const endOf = (note: PlannerNote) => Math.max(note.endTick, note.startTick + 1)
const EPSILON = 1e-6

/**
 * What one edge must stay outside of, over a stretch of time where the same things sound: `a`
 * just after `x`, `b` just before `y`. Kept as a low edge (smaller is further out); the high
 * edge is handled negated.
 */
interface Need {
  readonly x: number
  readonly y: number
  readonly a: number
  readonly b: number
}

const keysAt = (s: CageSpan, t: number) => {
  const f = s.end === s.start ? 0 : (t - s.start) / (s.end - s.start)
  return { lo: s.lo + ((s.toLo ?? s.lo) - s.lo) * f, hi: s.hi + ((s.toHi ?? s.hi) - s.hi) * f }
}
/** A lower bound of the need inside its stretch (the true one is concave: min of lines). */
const needAt = (e: Need, t: number) =>
  e.y === e.x ? Math.min(e.a, e.b) : e.a + ((e.b - e.a) * (t - e.x)) / (e.y - e.x)

/**
 * A hand's cage drawn as one outline per stretch between moves (milestone 11.5, review rounds
 * 3 and 4, "Rolling, simplified"):
 * - it encloses the positions, the reaches and every note while the hand holds it (until it
 *   lets go: `until`), so a reach is a bulge of the outline, not a box of its own;
 * - each edge holds one value a beat (`beatTicks`), the widest that beat needs, joined to the
 *   next by a short slope, gliding beats too (round 4: ramps drawn through a run spiked where a
 *   reach landed on a beat line; as steps a beat long, every slope is monotonic);
 * - an edge that would come in and go out again within OUTLINE_RULES.holdBeats stays out (round
 *   4: a ground bass in eighths otherwise notches in and out every beat);
 * - an edge change smaller than OUTLINE_RULES.minStep isn't drawn: the edge holds the wider
 *   value (round 5: Canon's 2-semitone steps and wobbles);
 * - none of that widens an outline past the maximum stretch (rule 3): a held edge comes back
 *   in, and a beat whose notes span more than the stretch over its length (a run, reaches
 *   either side) follows them within the beat instead;
 * - smoothing only ever moves an edge out: a final pass pushes out any part of a line that
 *   would cut a note, so no note is ever outside (the hard rule).
 */
export function cageOutlines(
  hand: Hand,
  positions: readonly HandPosition[],
  moves: readonly HandMove[],
  reaches: readonly HandReach[],
  notes: readonly PlannerNote[],
  until: (note: PlannerNote) => number,
  time: {
    readonly beat: (tick: number) => number
    readonly beatTicks: (from: number, to: number) => readonly number[]
  },
  maxStretch = 12,
): CageOutline[] {
  const mine = positions.filter((p) => p.hand === hand).sort((a, b) => a.start - b.start)
  const handMoves = moves.filter((m) => m.hand === hand)
  // Stretches between moves: positions that touch with no move between them.
  const pieces: HandPosition[][] = []
  for (const p of mine) {
    const piece = pieces[pieces.length - 1]
    const last = piece?.[piece.length - 1]
    if (
      piece !== undefined &&
      last !== undefined &&
      p.start === last.end &&
      !handMoves.some((m) => m.start === last.end)
    ) {
      piece.push(p)
    } else pieces.push([p])
  }
  const played = notes
    .map((n) => ({ key: clampKey(n.midi), start: n.startTick, end: Math.min(endOf(n), until(n)) }))
    .filter((n) => n.end > n.start)
  return pieces.map((piece) => {
    const start = (piece[0] as HandPosition).start
    const end = (piece[piece.length - 1] as HandPosition).end
    const clip = <S extends { start: number; end: number }>(s: S) => ({
      ...s,
      start: Math.max(start, s.start),
      end: Math.min(end, s.end),
    })
    const things: CageSpan[] = [
      ...piece,
      ...reaches.filter((r) => r.hand === hand).map(clip),
      ...played.map((n) => clip({ lo: n.key, hi: n.key, start: n.start, end: n.end })),
    ].filter((s) => s.end > s.start)
    const lows: Need[] = []
    const highs: Need[] = []
    const ticks = [...new Set([start, end, ...things.flatMap((s) => [s.start, s.end])])].sort(
      (a, b) => a - b,
    )
    things.sort((a, b) => a.start - b.start)
    let next = 0
    let active: CageSpan[] = []
    for (let i = 1; i < ticks.length; i++) {
      const x = ticks[i - 1] as number
      const y = ticks[i] as number
      while (next < things.length && (things[next] as CageSpan).start <= x) {
        active.push(things[next] as CageSpan)
        next++
      }
      active = active.filter((s) => s.end > x)
      if (active.length === 0) continue
      const atX = active.map((s) => keysAt(s, x))
      const atY = active.map((s) => keysAt(s, y))
      lows.push({
        x,
        y,
        a: Math.min(...atX.map((k) => k.lo)),
        b: Math.min(...atY.map((k) => k.lo)),
      })
      highs.push({
        x,
        y,
        a: -Math.max(...atX.map((k) => k.hi)),
        b: -Math.max(...atY.map((k) => k.hi)),
      })
    }
    // A part beat under half a beat at either end joins its neighbour, so an edge doesn't step
    // just after the outline starts or just before it ends (review round 4).
    const lines = time.beatTicks(start, end).filter((t) => t > start && t < end)
    if (lines.length > 0 && (lines[0] as number) - start < time.beat(start) / 2) lines.shift()
    const lastLine = lines[lines.length - 1]
    if (lastLine !== undefined && end - lastLine < time.beat(lastLine) / 2) lines.pop()
    const grid = [start, ...lines, end]
    const { lo, hi } = edges(lows, highs, grid, time.beat, maxStretch)
    return { hand, start, end, lo, hi }
  })
}

/** The first need ending after `t` (needs are in time order and never overlap). */
function firstAfter(needs: readonly Need[], t: number): number {
  let lo = 0
  let hi = needs.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if ((needs[mid] as Need).y > t) hi = mid
    else lo = mid + 1
  }
  return lo
}

/** The smallest of the needs over a stretch of time (as low edges). */
function minOver(needs: readonly Need[], t0: number, t1: number): number {
  let v = Infinity
  for (let i = firstAfter(needs, t0); i < needs.length; i++) {
    const e = needs[i] as Need
    if (e.x >= t1) break
    v = Math.min(v, e.a, e.b)
  }
  return v
}

/**
 * Both edges of one outline over its beat grid (as low edges: the high one negated): plateaus
 * a beat long, held out over short dips, small steps held at the wider value, all within the
 * octave ceiling, then pushed out to fit.
 */
function edges(
  lows: readonly Need[],
  highs: readonly Need[],
  beatGrid: readonly number[],
  beat: (tick: number) => number,
  maxStretch: number,
): { lo: OutlinePoint[]; hi: OutlinePoint[] } {
  const margins = (grid: readonly number[]) => {
    const n = grid.length - 1
    const len = (k: number) => (grid[k + 1] as number) - (grid[k] as number)
    // The short slope at each line: OUTLINE_RULES.slopeBeats each side, less in short cells.
    return grid.map((t, k) =>
      k === 0 || k === n
        ? 0
        : Math.min(beat(t) * OUTLINE_RULES.slopeBeats, len(k - 1) / 4, len(k) / 4),
    )
  }
  const plateaus = (needs: readonly Need[], grid: readonly number[], m: readonly number[]) =>
    grid
      .slice(0, -1)
      .map((t, k) =>
        minOver(needs, t - (m[k] as number), (grid[k + 1] as number) + (m[k + 1] as number)),
      )
  let grid = [...beatGrid]
  let margin = margins(grid)
  // Whole keys from the start (outwards), so the steps compared below are the steps drawn.
  const whole = (v: number) => Math.floor(v + EPSILON)
  let lo = plateaus(lows, grid, margin).map(whole)
  let hi = plateaus(highs, grid, margin).map(whole)
  // The ceiling: holding and the minimum step widen a beat only within the stretch (or not at
  // all where its own needs are wider already). Low edge first, then high.
  const width = (k: number) => -(hi[k] as number) - (lo[k] as number)
  const limit = lo.map((_, k) => Math.max(maxStretch, width(k)))
  const mayLo = (k: number, v: number) => -(hi[k] as number) - v <= (limit[k] as number)
  const mayHi = (k: number, v: number) => -v - (lo[k] as number) <= (limit[k] as number)
  holdOut(lo, mayLo)
  holdOut(hi, mayHi)
  minStep(lo, mayLo)
  minStep(hi, mayHi)
  // A beat whose own needs span more than the stretch over its length (a run, reaches either
  // side) is split where its needs change, so the outline follows the notes within it.
  const split = lo.map((_, k) => width(k) > maxStretch)
  if (split.some(Boolean)) {
    const fine: number[] = []
    const keep: (number | null)[][] = []
    for (let k = 0; k < lo.length; k++) {
      const t0 = grid[k] as number
      const t1 = grid[k + 1] as number
      fine.push(t0)
      keep.push(split[k] ? [null, null] : [lo[k] as number, hi[k] as number])
      if (!split[k]) continue
      // Both edges' needs change at the same ticks: the low edge's will do.
      for (let i = firstAfter(lows, t0); i < lows.length; i++) {
        const t = (lows[i] as Need).y
        if (t >= t1) break
        fine.push(t)
        keep.push([null, null])
      }
    }
    fine.push(grid[grid.length - 1] as number)
    grid = fine
    margin = margins(grid)
    const fineLo = plateaus(lows, grid, margin).map(whole)
    const fineHi = plateaus(highs, grid, margin).map(whole)
    lo = keep.map((v, k) => v[0] ?? (fineLo[k] as number))
    hi = keep.map((v, k) => v[1] ?? (fineHi[k] as number))
  }
  return {
    lo: fit(lows, points(grid, margin, lo)),
    hi: fit(highs, points(grid, margin, hi)).map((p) => ({ tick: p.tick, key: -p.key })),
  }
}

/** An edge's corners: each plateau between its slopes, none in the middle of a flat stretch. */
function points(
  grid: readonly number[],
  margin: readonly number[],
  value: readonly number[],
): OutlinePoint[] {
  let out: OutlinePoint[] = []
  for (let k = 0; k < value.length; k++) {
    const v = value[k] as number
    out.push(
      { tick: (grid[k] as number) + (margin[k] as number), key: v },
      { tick: (grid[k + 1] as number) - (margin[k + 1] as number), key: v },
    )
  }
  out = out.filter((p, i) => {
    const q = out[i - 1]
    return q === undefined || q.tick !== p.tick || q.key !== p.key
  })
  return out.filter((p, i) => {
    const q = out[i - 1]
    const r = out[i + 1]
    return q === undefined || r === undefined || q.key !== p.key || r.key !== p.key
  })
}

/**
 * Pushes out any line of an edge that would cut what it must enclose (exact: a line against a
 * stretch's lower bound is worst at the stretch's ends), then rounds to whole keys outwards.
 * The hard rule: whatever the calm rules did, nothing is left outside.
 */
function fit(needs: readonly Need[], points: readonly OutlinePoint[]): OutlinePoint[] {
  const out = points.map(() => 0)
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1] as OutlinePoint
    const q = points[i] as OutlinePoint
    if (q.tick <= p.tick) continue
    let worst = 0
    for (let j = firstAfter(needs, p.tick); j < needs.length; j++) {
      const e = needs[j] as Need
      if (e.x >= q.tick) break
      for (const t of [Math.max(e.x, p.tick), Math.min(e.y, q.tick)]) {
        const line = p.key + ((q.key - p.key) * (t - p.tick)) / (q.tick - p.tick)
        worst = Math.max(worst, line - needAt(e, t))
      }
    }
    out[i - 1] = Math.max(out[i - 1] as number, worst)
    out[i] = Math.max(out[i] as number, worst)
  }
  return points.map((p, i) => ({
    tick: p.tick,
    key: Math.floor(p.key - (out[i] as number) + EPSILON),
  }))
}

/**
 * Holds an edge (low-edge values, one a beat) out over dips: beats further in than the beats
 * either side, for at most OUTLINE_RULES.holdBeats beats, move out to the nearer of those two,
 * where `may` allows it (the ceiling).
 * The outline's ends count as out, so an edge never comes in for its first or last beats and a
 * short stay in a position is a box (review round 4, confirmed in round 5). Only ever out.
 */
function holdOut(value: number[], may: (k: number, v: number) => boolean): void {
  const n = value.length
  const hold = OUTLINE_RULES.holdBeats
  const at = (i: number) => (i < 0 || i >= n ? -Infinity : (value[i] as number))
  for (let changed = true; changed;) {
    changed = false
    for (let i = -1; i < n; i++) {
      for (let j = i + 2; j <= Math.min(n, i + hold + 1); j++) {
        // Both ends the outline's: the whole stay held at its widest.
        const fill = i < 0 && j >= n ? Math.min(...value) : Math.max(at(i), at(j))
        const run: number[] = []
        for (let k = Math.max(0, i + 1); k < Math.min(n, j); k++) {
          if ((value[k] as number) > fill) run.push(k)
        }
        // A hold is drawn whole or not at all: a part of one would notch the edge.
        if (run.length === 0 || !run.every((k) => may(k, fill))) continue
        for (const k of run) value[k] = fill
        changed = true
      }
    }
  }
}

/**
 * The minimum step (review round 5): neighbouring plateaus closer than OUTLINE_RULES.minStep
 * both take the wider value, so the edge holds instead of wobbling, where `may` allows it (the
 * ceiling). Only ever out.
 */
function minStep(value: number[], may: (k: number, v: number) => boolean): void {
  for (let changed = true; changed;) {
    changed = false
    for (let k = 0; k + 1 < value.length; k++) {
      const a = value[k] as number
      const b = value[k + 1] as number
      const v = Math.min(a, b)
      if (a !== b && Math.abs(a - b) < OUTLINE_RULES.minStep && may(k, v) && may(k + 1, v)) {
        value[k] = value[k + 1] = v
        changed = true
      }
    }
  }
}
