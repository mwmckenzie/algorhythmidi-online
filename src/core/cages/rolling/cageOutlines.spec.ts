// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { cageOutlines } from './cageOutlines'
import type { HandPosition } from './HandPosition'
import type { PlannerNote } from './PlannerNote'

const BEAT = 480
const n = (midi: number, from: number, to: number): PlannerNote => ({
  midi,
  startTick: from * BEAT,
  endTick: to * BEAT,
})
const position = (lo: number, hi: number, from: number, to: number): HandPosition => ({
  hand: 'right',
  lo,
  hi,
  start: from * BEAT,
  end: to * BEAT,
  stretched: false,
})
const time = {
  beat: () => BEAT,
  beatTicks: (from: number, to: number) => {
    const out: number[] = []
    for (let t = Math.ceil(from / BEAT) * BEAT; t < to; t += BEAT) out.push(t)
    return out
  },
}
const outline = (positions: HandPosition[], notes: PlannerNote[]) =>
  cageOutlines('right', positions, [], [], notes, () => Infinity, time)

describe('cageOutlines', () => {
  it('bulges for a brief reach and holds it for its beat, with short slopes either side', () => {
    const [o] = outline([position(60, 67, 0, 8)], [n(64, 0, 8), n(72, 3.25, 3.5)])
    expect(o?.lo).toEqual([
      { tick: 0, key: 60 },
      { tick: 8 * BEAT, key: 60 },
    ])
    // The beat holds wide from its line (an eighth of a beat of slope each side).
    expect(o?.hi).toEqual([
      { tick: 0, key: 67 },
      { tick: 1380, key: 67 },
      { tick: 1500, key: 72 },
      { tick: 1860, key: 72 },
      { tick: 1980, key: 67 },
      { tick: 8 * BEAT, key: 67 },
    ])
  })

  it('holds a reach out to the outline’s end when it comes within two beats of it', () => {
    const [o] = outline([position(60, 67, 0, 8)], [n(64, 0, 8), n(72, 1.25, 1.5)])
    expect(o?.hi).toEqual([
      { tick: 0, key: 72 },
      { tick: 900, key: 72 },
      { tick: 1020, key: 67 },
      { tick: 8 * BEAT, key: 67 },
    ])
  })

  it('draws a stay of two beats or less as a box at its widest', () => {
    const [o] = outline([position(60, 67, 0, 2)], [n(60, 0, 1), n(70, 1, 2)])
    expect(o?.hi).toEqual([
      { tick: 0, key: 70 },
      { tick: 2 * BEAT, key: 70 },
    ])
  })

  it('stays out over a beat between two reaches (out and back within a beat)', () => {
    const [o] = outline([position(60, 67, 0, 4)], [n(64, 0, 4), n(72, 0.5, 0.75), n(72, 2.25, 2.5)])
    expect(Math.max(...(o?.hi ?? []).map((p) => p.key))).toBe(72)
    // No point at 67 between the two reaches.
    const between = (o?.hi ?? []).filter((p) => p.tick > BEAT && p.tick < 2 * BEAT)
    expect(between.every((p) => p.key === 72)).toBe(true)
  })

  it('holds out over a dip of up to two beats, and comes in for a longer one', () => {
    const hiOver = (gap: number) => {
      const [o] = outline(
        [position(60, 67, 0, 8)],
        [n(64, 0, 8), n(72, 0.25, 0.5), n(72, 1.25 + gap, 1.5 + gap)],
      )
      return (o?.hi ?? []).filter((p) => p.tick > BEAT && p.tick < (gap + 1) * BEAT)
    }
    // Reaches in beats 0 and 3: beats 1 and 2 stay out.
    expect(hiOver(2).every((p) => p.key === 72)).toBe(true)
    // Reaches in beats 0 and 4: three beats between, so the edge comes in.
    expect(hiOver(3).some((p) => p.key === 67)).toBe(true)
  })

  it('draws a glide as monotonic steps a beat long, with no spike', () => {
    const glide: HandPosition = { ...position(60, 67, 0, 4), toLo: 64, toHi: 71 }
    const notes = [0, 1, 2, 3].map((b) => n(60 + b, b, b + 0.25))
    // A reach landing just after a beat line, which a ramp's corner would spike to.
    notes.push(n(73, 2.02, 2.1))
    const [o] = cageOutlines('right', [glide], [], [], notes, () => Infinity, time)
    const keys = (o?.lo ?? []).map((p) => p.key)
    expect(keys).toEqual([...keys].sort((a, b) => a - b))
    // The high edge goes out once for the reach and comes back once: no out-and-back inside.
    const hi = (o?.hi ?? []).map((p) => p.key)
    const turns = hi.filter(
      (k, i) => i > 0 && i < hi.length - 1 && k > hi[i - 1]! && k > hi[i + 1]!,
    )
    expect(turns.length).toBeLessThanOrEqual(1)
  })

  it('starts a new outline at each move', () => {
    const out = cageOutlines(
      'right',
      [position(60, 67, 0, 2), position(72, 79, 2, 4)],
      [
        {
          hand: 'right',
          from: { lo: 60, hi: 67 },
          to: { lo: 72, hi: 79 },
          start: 2 * BEAT,
          end: 2 * BEAT,
        },
      ],
      [],
      [n(62, 0, 2), n(74, 2, 4)],
      () => Infinity,
      time,
    )
    expect(out.map((o) => [o.start / BEAT, o.end / BEAT])).toEqual([
      [0, 2],
      [2, 4],
    ])
  })
})
