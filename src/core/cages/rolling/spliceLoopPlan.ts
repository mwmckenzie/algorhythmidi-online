import type { CageOutline } from './CageOutline'
import { edgeAt } from './edgeAt'
import type { OutlinePoint } from './OutlinePoint'
import type { RollingCages } from './RollingCages'

interface Span {
  readonly start: number
  readonly end: number
}

/**
 * A song's rolling cages with a loop's own plan inside the loop (milestone 11.5, plan
 * question 6): inside the region (and so in its Next repeats, copied from it) the loop's plan,
 * planned from the loop's notes only; outside it the song's. Where they meet, the cages are
 * cut, each piece closed; a move across the meeting is dropped. Pure.
 */
export function spliceLoopPlan(
  song: RollingCages,
  loop: RollingCages,
  region: { readonly startTick: number; readonly endTick: number },
): RollingCages {
  const { startTick: a, endTick: b } = region
  /** A span's parts outside the region. */
  const outside = <S extends Span>(s: S): S[] =>
    [
      { ...s, end: Math.min(s.end, a) },
      { ...s, start: Math.max(s.start, b) },
    ].filter((p) => p.end > p.start)
  /** A span's part inside the region. */
  const inside = <S extends Span>(s: S): S[] => {
    const p = { ...s, start: Math.max(s.start, a), end: Math.min(s.end, b) }
    return p.end > p.start ? [p] : []
  }
  const within = (s: Span) => s.start >= a && s.end <= b
  const clear = (s: Span) => s.end <= a || s.start >= b
  // As the planner lists them: the right hand's, then the left's, each in time order.
  const HAND_ORDER = { right: 0, left: 1 } as const
  const byStart = <S extends Span & { readonly hand?: 'right' | 'left' }>(list: S[]) =>
    list.sort(
      (x, y) =>
        (x.hand === undefined || y.hand === undefined
          ? 0
          : HAND_ORDER[x.hand] - HAND_ORDER[y.hand]) || x.start - y.start,
    )
  return {
    // A sloped glide piece cut part-way would need new end keys: the loop plan covers inside.
    positions: byStart([
      ...song.positions.flatMap((p) => outside(p).map((q) => sliceGlide(p, q))),
      ...loop.positions.flatMap((p) => inside(p).map((q) => sliceGlide(p, q))),
    ]),
    moves: byStart([...song.moves.filter(clear), ...loop.moves.filter(within)]),
    overlaps: byStart([...song.overlaps.flatMap(outside), ...loop.overlaps.flatMap(inside)]),
    rests: byStart([...song.rests.flatMap(outside), ...loop.rests.flatMap(inside)]),
    reaches: byStart([...song.reaches.flatMap(outside), ...loop.reaches.flatMap(inside)]),
    pedalHolds: [
      ...song.pedalHolds.filter((h) => h.from < a || h.from >= b),
      ...loop.pedalHolds.filter((h) => h.from >= a && h.from < b),
    ],
    outlines: byStart(
      [
        ...song.outlines.flatMap((o) => [
          cut(o, o.start, Math.min(o.end, a)),
          cut(o, Math.max(o.start, b), o.end),
        ]),
        ...loop.outlines.map((o) => cut(o, Math.max(o.start, a), Math.min(o.end, b))),
      ].filter((o): o is CageOutline => o !== null),
    ),
    likelyWrongHand: song.likelyWrongHand,
  }
}

/** A glide piece's keys over part of its span (a flat piece is the same throughout). */
function sliceGlide<P extends Span & { lo: number; hi: number; toLo?: number; toHi?: number }>(
  whole: P,
  part: P,
): P {
  if (whole.toLo === undefined && whole.toHi === undefined) return part
  const at = (t: number, from: number, to: number) =>
    from + ((to - from) * (t - whole.start)) / (whole.end - whole.start)
  const lo = whole.lo
  const hi = whole.hi
  const toLo = whole.toLo ?? lo
  const toHi = whole.toHi ?? hi
  return {
    ...part,
    lo: Math.floor(at(part.start, lo, toLo)),
    hi: Math.ceil(at(part.start, hi, toHi)),
    toLo: Math.floor(at(part.end, lo, toLo)),
    toHi: Math.ceil(at(part.end, hi, toHi)),
  }
}

/** An outline from `from` to `to` (null if empty), its edges cut there on whole keys, outwards. */
function cut(o: CageOutline, from: number, to: number): CageOutline | null {
  if (to <= from) return null
  if (from === o.start && to === o.end) return o
  const edge = (points: readonly OutlinePoint[], round: (v: number) => number) => [
    { tick: from, key: round(edgeAt(points, from, true)) },
    ...points.filter((p) => p.tick > from && p.tick < to),
    { tick: to, key: round(edgeAt(points, to)) },
  ]
  return {
    ...o,
    start: from,
    end: to,
    lo: edge(o.lo, (v) => Math.floor(v + 1e-6)),
    hi: edge(o.hi, (v) => Math.ceil(v - 1e-6)),
  }
}
