import type { Hand } from '../../hands/Hand'
import { PIANO_HIGH } from '../PIANO_HIGH'
import { PIANO_LOW } from '../PIANO_LOW'
import type { CageOverlap } from './CageOverlap'
import type { HandMove } from './HandMove'
import type { HandPosition } from './HandPosition'
import type { HandRest } from './HandRest'
import type { PlannerNote } from './PlannerNote'

type Mutable<T> = { -readonly [K in keyof T]: T[K] }

const endOf = (note: PlannerNote) => Math.max(note.endTick, note.startTick + 1)
const during = (a: { start: number; end: number }, b: { start: number; end: number }) =>
  a.start < b.end && b.start < a.end
/** The keys a position covers over its whole span (a glide segment's both ends). */
const keysOf = (p: HandPosition) => ({
  lo: Math.min(p.lo, p.toLo ?? p.lo),
  hi: Math.max(p.hi, p.toHi ?? p.hi),
})
const sharesKeys = (a: { lo: number; hi: number }, b: { lo: number; hi: number }) =>
  Math.max(a.lo, b.lo) <= Math.min(a.hi, b.hi)

/**
 * Keeps the hands' cages apart (milestone 11.5, step 4, rule 6), in the spec's order:
 * 1. shift a position within its spare room (it must still cover every note sounding in it);
 * 2. delay a move until the other hand has left the keys it moves into;
 * 3. otherwise the notes really cross or share keys: keep both and record the overlap.
 * Never adds a move. A hand at rest (`rests`) never counts as an overlap (review round 2).
 * `notes` are each hand's notes, for the spare room.
 */
export function resolveOverlaps(
  positions: readonly HandPosition[],
  moves: readonly HandMove[],
  notes: Readonly<Record<Hand, readonly PlannerNote[]>>,
  rests: readonly HandRest[] = [],
): {
  readonly positions: HandPosition[]
  readonly moves: HandMove[]
  readonly overlaps: CageOverlap[]
} {
  const ps: Mutable<HandPosition>[] = positions.map((p) => ({ ...p }))
  const ms: Mutable<HandMove>[] = moves.map((m) => ({ ...m }))
  // Each move joins a hand's position ending at its start to the one starting at its end.
  const linked = ms.map((m) => ({
    from: ps.find((p) => p.hand === m.hand && p.end === m.start),
    to: ps.find((p) => p.hand === m.hand && p.start === m.end),
  }))
  /** The parts of [start, end) where neither hand rests. */
  const playing = (start: number, end: number) => {
    let parts: [number, number][] = [[start, end]]
    for (const r of rests) {
      parts = parts.flatMap(([s, e]): [number, number][] => {
        if (r.end <= s || r.start >= e) return [[s, e]]
        return [
          [s, Math.min(e, r.start)],
          [Math.max(s, r.end), e],
        ].filter(([a, b]) => (b as number) > (a as number)) as [number, number][]
      })
    }
    return parts
  }
  const clash = (a: HandPosition, b: HandPosition) =>
    a.hand !== b.hand &&
    during(a, b) &&
    sharesKeys(keysOf(a), keysOf(b)) &&
    playing(Math.max(a.start, b.start), Math.min(a.end, b.end)).length > 0
  const room = (p: HandPosition) => {
    const sounding = notes[p.hand].filter((n) => n.startTick < p.end && endOf(n) > p.start)
    const keys = keysOf(p)
    const span = keys.hi - keys.lo
    const low = Math.min(...sounding.map((n) => n.midi))
    const high = Math.max(...sounding.map((n) => n.midi))
    // How far the whole position may shift down (negative) or up and still cover its notes.
    return sounding.length === 0
      ? { down: keys.lo - PIANO_LOW, up: PIANO_HIGH - keys.hi }
      : {
          down: Math.max(0, keys.lo - Math.max(PIANO_LOW, high - span)),
          up: Math.max(0, Math.min(low, PIANO_HIGH - span) - keys.lo),
        }
  }
  const shift = (p: Mutable<HandPosition>, by: number) => {
    if (by === 0) return
    p.lo += by
    p.hi += by
    if (p.toLo !== undefined) p.toLo += by
    if (p.toHi !== undefined) p.toHi += by
    linked.forEach((link, i) => {
      const m = ms[i] as Mutable<HandMove>
      if (link.from === p) m.from = { lo: p.toLo ?? p.lo, hi: p.toHi ?? p.hi }
      if (link.to === p) m.to = { lo: p.lo, hi: p.hi }
    })
  }

  // 1. Spare room: the upper hand up, the lower one down, as far as needed and allowed.
  for (const a of ps) {
    for (const b of ps) {
      if (a.hand !== 'right' || b.hand !== 'left' || !clash(a, b)) continue
      const ka = keysOf(a)
      const kb = keysOf(b)
      const [upper, lower] = ka.lo + ka.hi >= kb.lo + kb.hi ? [a, b] : [b, a]
      const need = keysOf(lower).hi - keysOf(upper).lo + 1
      const up = Math.min(need, room(upper).up)
      const down = Math.min(need - up, room(lower).down)
      if (up + down < need) continue
      shift(upper, up)
      shift(lower, -down)
      // A shift must not run into another position: undo it if it did.
      if (ps.some((o) => (o !== lower && clash(upper, o)) || (o !== upper && clash(lower, o)))) {
        shift(upper, -up)
        shift(lower, down)
      }
    }
  }

  // 2. Delay: a move into keys the other hand still holds waits until it leaves, as long as it
  //    still arrives by its first onset.
  ms.forEach((m, i) => {
    const link = linked[i]
    const leaving = ps.filter(
      (o) => o.hand !== m.hand && sharesKeys(keysOf(o), m.to) && o.end > m.start && o.end <= m.end,
    )
    if (leaving.length === 0 || link?.from === undefined) return
    const at = Math.max(...leaving.map((o) => o.end))
    m.start = at
    link.from.end = at
  })

  // 3. What still overlaps while both hands play is real.
  const overlaps: CageOverlap[] = []
  for (const r of ps) {
    for (const l of ps) {
      if (r.hand !== 'right' || l.hand !== 'left' || !clash(r, l)) continue
      const kr = keysOf(r)
      const kl = keysOf(l)
      for (const [start, end] of playing(Math.max(r.start, l.start), Math.min(r.end, l.end))) {
        overlaps.push({ lo: Math.max(kr.lo, kl.lo), hi: Math.min(kr.hi, kl.hi), start, end })
      }
    }
  }
  overlaps.sort((a, b) => a.start - b.start || a.lo - b.lo)
  return { positions: ps, moves: ms, overlaps }
}
