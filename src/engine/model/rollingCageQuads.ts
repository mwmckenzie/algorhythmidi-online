import { OUTLINE_RULES } from '@/core/cages/rolling/OUTLINE_RULES'
import { outlineMoves } from '@/core/cages/rolling/outlineMoves'
import type { CageOutline } from '@/core/cages/rolling/CageOutline'
import type { RollingCages } from '@/core/cages/rolling/RollingCages'
import type { Hand } from '@/core/hands/Hand'

import type { CageQuad } from './cageQuads'
import { keyLayout } from './keyLayout'
import { KEYBOARD } from './KEYBOARD'

/** Beyond any x on the highway: a gap reaching it covers that side of an end. */
const FAR = 1e4

/** A slice of an outline being built: its ends' gaps and its inset borders. */
interface Slice {
  gapStart?: [number, number]
  gapEnd?: [number, number]
  inset: [number, number, number, number]
}

/** A point of an edge: x in world units at a tick. */
interface EdgePoint {
  readonly tick: number
  readonly x: number
}

/**
 * An edge's x at `tick`, linear between its points. Where the edge jumps (two points on one
 * tick), `after` picks the value just after the tick, else just before.
 */
function xAt(edge: readonly EdgePoint[], tick: number, after: boolean): number {
  // After: the last point at or before the tick; before: the first point at or after it.
  const i = after ? firstPast(edge, (t) => t > tick) - 1 : firstPast(edge, (t) => t >= tick)
  const at = edge[i]
  if (at !== undefined && at.tick === tick) return at.x
  // Between two points (or beyond the ends: the nearest end).
  const a = after ? at : edge[i - 1]
  const b = after ? edge[i + 1] : at
  if (a === undefined) return b?.x ?? 0
  if (b === undefined) return a.x
  return a.x + ((b.x - a.x) * (tick - a.tick)) / (b.tick - a.tick)
}

/** The first index whose tick passes `test` (ticks in order), or the length: a binary search. */
function firstPast<T extends { readonly tick: number }>(
  list: readonly T[],
  test: (tick: number) => boolean,
): number {
  let lo = 0
  let hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (test((list[mid] as T).tick)) hi = mid
    else lo = mid + 1
  }
  return lo
}

/**
 * One hand's rolling cages (milestone 11.5) as cage-layer quads, sorted by start:
 * - **each outline** (one per stretch between moves) cut into slices at every point of its
 *   edges, its comfortable position and its rests: slices join with open ends, so the outline
 *   is one shape with one border; the position is a soft tint inside it, changing over an
 *   eighth of a beat either side of a reshape so it has no edge of its own (review round 4);
 *   where an edge steps (the carve-out, review round 5), the step has a border of its own;
 *   where its sides or steps touch the other hand's cage, their borders are inset onto its own
 *   side, so both hands' borders show (review round 6: elsewhere borders are centred);
 * - **move ribbons** from the end of the outline a hand leaves to the start of the next, only
 *   with OUTLINE_RULES.minRibbonBeats of free time or more: with less, the outlines meet and
 *   the later one leaves out the boundary the earlier one's end draws (one border);
 * - **keys both hands share** (with the right hand: drawn over both cages).
 */
export function rollingCageQuads(
  plan: RollingCages,
  hand: Hand,
  beat: (tick: number) => number,
): CageQuad[] {
  const keys = keyLayout()
  const key = (midi: number) =>
    keys[Math.min(KEYBOARD.highest, Math.max(KEYBOARD.lowest, Math.round(midi))) - KEYBOARD.lowest]
  const left = (midi: number) => key(midi)?.x ?? 0
  const right = (midi: number) => {
    const k = key(midi)
    return k === undefined ? 0 : k.x + k.width
  }
  const out: CageQuad[] = []
  const positions = plan.positions.filter((p) => p.hand === hand).sort((a, b) => a.start - b.start)
  const rests = plan.rests.filter((r) => r.hand === hand)
  const loX = (o: CageOutline) => o.lo.map((p) => ({ tick: p.tick, x: left(p.key) }))
  const hiX = (o: CageOutline) => o.hi.map((p) => ({ tick: p.tick, x: right(p.key) }))
  const mine = plan.outlines.filter((o) => o.hand === hand && o.end > o.start)
  const others = plan.outlines.filter((o) => o.hand !== hand && o.end > o.start)
  const othersByStart = others
    .map((outline) => ({ tick: outline.start, outline }))
    .sort((a, b) => a.tick - b.tick)
  /** How close two sides are to touch: a black key's half overlaps its white neighbours. */
  const NEAR = KEYBOARD.blackWidth / 2 + 1e-6
  /** Each outline's drawn edges in x. */
  const xEdges = new Map(plan.outlines.map((o) => [o, { lo: loX(o), hi: hiX(o) }] as const))
  /**
   * Whether an outline's sides touch the other hand's cage anywhere from `a` to `b` (in x: the
   * same edge within half a black key, or crossed), both outlines straight in between: so the
   * distance between two sides is linear there, and nearest at an end.
   */
  const touching = (o: CageOutline, a: number, b: number) => {
    const middle = (a + b) / 2
    const k = firstPast(othersByStart, (t) => t > middle) - 1
    const candidate = othersByStart[k]?.outline
    const p = candidate !== undefined && middle < candidate.end ? candidate : undefined
    const mineX = xEdges.get(o)
    const theirX = p === undefined ? undefined : xEdges.get(p)
    if (mineX === undefined || theirX === undefined) return { lo: false, hi: false }
    const x = (edge: readonly EdgePoint[], t: number) => xAt(edge, t, t === a)
    const reaches = (f: (t: number) => number) => Math.max(f(a), f(b)) >= -NEAR
    return {
      lo:
        x(theirX.lo, middle) < x(mineX.lo, middle) &&
        reaches((t) => x(theirX.hi, t) - x(mineX.lo, t)),
      hi:
        x(theirX.hi, middle) > x(mineX.hi, middle) &&
        reaches((t) => x(mineX.hi, t) - x(theirX.lo, t)),
    }
  }
  /**
   * The ticks inside `o` (beyond its own cuts) where its sides start or stop touching the
   * other hand's cage, and whether they touch in each slice the cuts make.
   */
  const touchCuts = (o: CageOutline, own: readonly number[]) => {
    const theirs = others
      .filter((q) => q.start < o.end && q.end > o.start)
      .flatMap((q) => [q.start, q.end, ...q.lo.map((p) => p.tick), ...q.hi.map((p) => p.tick)])
    const all = [
      ...new Set([...own, ...o.lo.map((p) => p.tick), ...o.hi.map((p) => p.tick), ...theirs]),
    ]
      .filter((t) => t >= o.start && t <= o.end)
      .sort((a, b) => a - b)
    const ownSet = new Set(own)
    const cuts: number[] = []
    const states: { tick: number; lo: boolean; hi: boolean }[] = []
    for (let i = 1; i < all.length; i++) {
      const a = all[i - 1] as number
      const now = touching(o, a, all[i] as number)
      const last = states[states.length - 1]
      if (last !== undefined && (now.lo !== last.lo || now.hi !== last.hi || ownSet.has(a))) {
        if (!ownSet.has(a)) cuts.push(a)
      }
      // One state a slice: touching anywhere in it.
      if (last !== undefined && !ownSet.has(a) && now.lo === last.lo && now.hi === last.hi) continue
      states.push({ tick: a, ...now })
    }
    /** Whether the sides touch anywhere from `t0` to `t1` (states start in order). */
    const at = (t0: number, t1: number) => {
      let lo = false
      let hi = false
      for (let k = Math.max(0, firstPast(states, (t) => t > t0) - 1); k < states.length; k++) {
        const st = states[k] as (typeof states)[number]
        if (st.tick >= t1) break
        lo ||= st.lo
        hi ||= st.hi
      }
      return { lo, hi }
    }
    return { cuts, at }
  }
  for (const o of mine) {
    const lo = loX(o)
    const hi = hiX(o)
    // The comfortable position's edges, eased over an eighth of a beat at each reshape.
    const inLo: EdgePoint[] = []
    const inHi: EdgePoint[] = []
    const inside = positions.filter((p) => p.start < o.end && p.end > o.start)
    inside.forEach((p, i) => {
      const start = Math.max(o.start, p.start)
      const end = Math.min(o.end, p.end)
      const ease = Math.min(beat(start) / 8, (end - start) / 4)
      const into = i === 0 ? start : start + ease
      const outOf = i === inside.length - 1 ? end : end - Math.min(beat(end) / 8, (end - start) / 4)
      inLo.push({ tick: into, x: left(p.lo) }, { tick: outOf, x: left(p.toLo ?? p.lo) })
      inHi.push({ tick: into, x: right(p.hi) }, { tick: outOf, x: right(p.toHi ?? p.hi) })
    })
    const cuts = [
      o.start,
      o.end,
      ...[...lo, ...hi, ...inLo, ...inHi].map((p) => p.tick),
      ...rests.flatMap((r) => [r.start, r.end]),
    ].filter((t) => t >= o.start && t <= o.end)
    const touch = touchCuts(o, cuts)
    const ticks = [...new Set([...cuts, ...touch.cuts])].sort((a, b) => a - b)
    // The outline this one meets at its start, if any: its end draws the shared boundary.
    const before = mine.find((p) => p.end === o.start)
    // Where each slice's sides touch the other hand's cage (review round 6): inset borders.
    const sides = ticks.slice(1).map((b, i) => touch.at(ticks[i] as number, b))
    const slices: Slice[] = []
    for (let i = 1; i < ticks.length; i++) {
      const t = ticks[i - 1] as number
      const slice: Slice = { inset: [sides[i - 1]?.lo ? 1 : 0, sides[i - 1]?.hi ? 1 : 0, 0, 0] }
      if (i === 1) {
        if (before !== undefined) {
          slice.gapStart = [xAt(loX(before), t, false), xAt(hiX(before), t, false)]
        }
      } else {
        // A step at the cut: the border runs along it, drawn by whichever side is wider.
        const a = xAt(lo, t, false)
        const b = xAt(lo, t, true)
        const c = xAt(hi, t, false)
        const d = xAt(hi, t, true)
        const previous = slices[slices.length - 1] as Slice
        if (b < a || d > c) slice.gapStart = [b < a ? a : -FAR, d > c ? c : FAR]
        if (a < b || c > d) previous.gapEnd = [a < b ? b : -FAR, c > d ? d : FAR]
        // A step where the hands touch, on either side of it, is inset too.
        const near = [sides[i - 2], sides[i - 1]]
        const step =
          (a !== b && near.some((n) => n?.lo === true)) ||
          (c !== d && near.some((n) => n?.hi === true))
        if (step && slice.gapStart !== undefined) slice.inset[2] = 1
        if (step && previous.gapEnd !== undefined) previous.inset[3] = 1
      }
      slices.push(slice)
    }
    for (let i = 1; i < ticks.length; i++) {
      const a = ticks[i - 1] as number
      const b = ticks[i] as number
      const middle = (a + b) / 2
      const { gapStart, gapEnd, inset } = slices[i - 1] as Slice
      const tint = (edge: readonly EdgePoint[], t: number, after: boolean, wide: number) =>
        edge.length === 0 ? wide : xAt(edge, t, after)
      out.push({
        x0: xAt(lo, a, true),
        x1: xAt(hi, a, true),
        x0End: xAt(lo, b, false),
        x1End: xAt(hi, b, false),
        inner: [
          tint(inLo, a, true, -1),
          tint(inHi, a, true, KEYBOARD.width + 1),
          tint(inLo, b, false, -1),
          tint(inHi, b, false, KEYBOARD.width + 1),
        ],
        kind: 'cage',
        startTick: a,
        endTick: b,
        openStart: a !== o.start,
        openEnd: b !== o.end,
        ...(gapStart === undefined ? {} : { startGap: gapStart }),
        ...(gapEnd === undefined ? {} : { endGap: gapEnd }),
        ...(inset.some((v) => v === 1) ? { inset } : {}),
        spanStart: o.start,
        spanEnd: o.end,
        carried: rests.some((r) => r.start <= middle && r.end > middle),
        deck: -1,
      })
    }
  }
  for (const m of outlineMoves(plan.outlines, plan.moves)) {
    if (m.hand !== hand || m.end - m.start < beat(m.end) * OUTLINE_RULES.minRibbonBeats) continue
    const start = m.start
    const quad = {
      x0: left(m.from.lo),
      x1: right(m.from.hi),
      x0End: left(m.to.lo),
      x1End: right(m.to.hi),
    }
    out.push({
      ...quad,
      inner: [quad.x0 - 2, quad.x1 + 2, quad.x0End - 2, quad.x1End + 2],
      kind: 'ribbon',
      startTick: start,
      endTick: m.end,
      // The outlines it joins draw the ends.
      openStart: true,
      openEnd: true,
      spanStart: start,
      spanEnd: m.end,
      carried: false,
      deck: -1,
    })
  }
  if (hand === 'right') {
    for (const s of plan.overlaps) {
      if (!(s.end > s.start)) continue
      const x0 = left(s.lo)
      const x1 = right(s.hi)
      out.push({
        x0,
        x1,
        x0End: x0,
        x1End: x1,
        inner: [x0 - 2, x1 + 2, x0 - 2, x1 + 2],
        kind: 'shared',
        startTick: s.start,
        endTick: s.end,
        openStart: false,
        openEnd: false,
        spanStart: s.start,
        spanEnd: s.end,
        carried: false,
        deck: -1,
      })
    }
  }
  return out.sort((a, b) => a.startTick - b.startTick)
}
