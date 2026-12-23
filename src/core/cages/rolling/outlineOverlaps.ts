import type { Hand } from '../../hands/Hand'
import type { CageOutline } from './CageOutline'
import type { CageOverlap } from './CageOverlap'
import { edgeAt } from './edgeAt'
import type { HandWindow } from './HandWindow'
import type { PlannerNote } from './PlannerNote'
import { playedRanges } from './playedRanges'

const endOf = (note: PlannerNote) => Math.max(note.endTick, note.startTick + 1)

/**
 * Where both hands' outlines cover a key at once (milestone 11.5, review round 5), in key-beats
 * by kind, and the keys drawn shared:
 * - **shared:** both hands play that key within half a beat of the moment: hatched;
 * - **crossing:** the hands' notes cross there, so each outline must reach past the other's
 *   nearest note (the hard rule wins over the carve-out): not hatched;
 * - **other:** anything else: the carve-out should leave none.
 * A key is covered where its centre is inside the outline. Only time inside `window` counts.
 */
export function outlineOverlaps(
  outlines: readonly CageOutline[],
  notes: Readonly<Record<Hand, readonly PlannerNote[]>>,
  until: (note: PlannerNote) => number,
  beat: (tick: number) => number,
  window: { readonly start: number; readonly end: number } = { start: -Infinity, end: Infinity },
): {
  readonly shared: CageOverlap[]
  readonly keyBeats: { readonly shared: number; readonly crossing: number; readonly other: number }
} {
  const of = (hand: Hand) => outlines.filter((o) => o.hand === hand)
  const right = of('right')
  const left = of('left')
  const keyBeats = { shared: 0, crossing: 0, other: 0 }
  if (right.length === 0 || left.length === 0) return { shared: [], keyBeats }
  const ticks = [
    ...new Set(
      [
        ...outlines.flatMap((o) => [o.start, o.end, ...[...o.lo, ...o.hi].map((p) => p.tick)]),
        ...notes.right.flatMap((n) => [n.startTick, Math.min(endOf(n), until(n))]),
        ...notes.left.flatMap((n) => [n.startTick, Math.min(endOf(n), until(n))]),
      ].filter(Number.isFinite),
    ),
  ].sort((a, b) => a - b)
  const played = {
    right: playedRanges(notes.right, right, until, ticks),
    left: playedRanges(notes.left, left, until, ticks),
  }
  const byKey = (list: readonly PlannerNote[]) => {
    const map = new Map<number, { start: number; end: number }[]>()
    for (const n of list) {
      const spans = map.get(n.midi) ?? []
      spans.push({ start: n.startTick, end: Math.min(endOf(n), until(n)) })
      map.set(n.midi, spans)
    }
    return map
  }
  const keys = { right: byKey(notes.right), left: byKey(notes.left) }
  const plays = (hand: Hand, key: number, from: number, to: number) =>
    (keys[hand].get(key) ?? []).some((s) => s.start < to && s.end > from)
  const covered = (list: readonly CageOutline[], tick: number): HandWindow | null => {
    const o = list.find((c) => c.start <= tick && tick < c.end)
    if (o === undefined) return null
    return {
      lo: Math.ceil(edgeAt(o.lo, tick) - 0.5),
      hi: Math.floor(edgeAt(o.hi, tick) + 0.5),
    }
  }
  const shared: CageOverlap[] = []
  const open = new Map<string, CageOverlap & { end: number }>()
  for (let i = 0; i + 1 < ticks.length; i++) {
    const x = Math.max(ticks[i] as number, window.start)
    const y = Math.min(ticks[i + 1] as number, window.end)
    if (y <= x) continue
    const middle = (x + y) / 2
    const r = covered(right, middle)
    const l = covered(left, middle)
    if (r === null || l === null) continue
    const lo = Math.max(r.lo, l.lo)
    const hi = Math.min(r.hi, l.hi)
    if (lo > hi) continue
    const beats = (y - x) / beat(x)
    const half = beat(x) / 2
    const pr = played.right[i] ?? null
    const pl = played.left[i] ?? null
    // Which hand's notes lie higher, and where they cross.
    let cross: HandWindow | null = null
    if (pr !== null && pl !== null) {
      const [upper, lower] = pr.lo + pr.hi >= pl.lo + pl.hi ? [pr, pl] : [pl, pr]
      if (lower.hi >= upper.lo) cross = { lo: upper.lo, hi: lower.hi }
    }
    let run: { lo: number; hi: number } | null = null
    const flush = () => {
      if (run === null) return
      const id = `${run.lo}:${run.hi}`
      const prev = open.get(id)
      if (prev !== undefined && prev.end === x) prev.end = y
      else {
        const piece = { lo: run.lo, hi: run.hi, start: x, end: y }
        shared.push(piece)
        open.set(id, piece)
      }
      run = null
    }
    for (let k = lo; k <= hi; k++) {
      if (plays('right', k, x - half, y + half) && plays('left', k, x - half, y + half)) {
        keyBeats.shared += beats
        if (run !== null && run.hi === k - 1) run.hi = k
        else {
          flush()
          run = { lo: k, hi: k }
        }
        continue
      }
      flush()
      if (cross !== null && k >= cross.lo && k <= cross.hi) keyBeats.crossing += beats
      else keyBeats.other += beats
    }
    flush()
  }
  return { shared: shared.sort((a, b) => a.start - b.start || a.lo - b.lo), keyBeats }
}
