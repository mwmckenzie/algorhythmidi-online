// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { Hand } from '../../hands/Hand'
import type { CageOutline } from './CageOutline'
import { carveOutlines } from './carveOutlines'
import { edgeAt } from './edgeAt'
import { outlineOverlaps } from './outlineOverlaps'

const BEAT = 480
const box = (hand: Hand, lo: number, hi: number, start: number, end: number): CageOutline => ({
  hand,
  start: start * BEAT,
  end: end * BEAT,
  lo: [
    { tick: start * BEAT, key: lo },
    { tick: end * BEAT, key: lo },
  ],
  hi: [
    { tick: start * BEAT, key: hi },
    { tick: end * BEAT, key: hi },
  ],
})
const n = (midi: number, from: number, to: number) => ({
  midi,
  startTick: from * BEAT,
  endTick: to * BEAT,
})
const carve = (
  outlines: CageOutline[],
  right: ReturnType<typeof n>[],
  left: ReturnType<typeof n>[],
) => {
  const out = carveOutlines(
    outlines,
    { right, left },
    () => Infinity,
    () => 480,
  )
  return {
    out,
    keyBeats: outlineOverlaps(
      out,
      { right, left },
      () => Infinity,
      () => BEAT,
    ).keyBeats,
  }
}
const of = (outlines: CageOutline[], hand: Hand) => outlines.find((o) => o.hand === hand)

describe('carveOutlines', () => {
  it('splits keys neither hand plays at the middle of the gap between their nearest notes', () => {
    const { out, keyBeats } = carve(
      [box('right', 58, 67, 0, 4), box('left', 50, 63, 0, 4)],
      [n(64, 0, 4)],
      [n(55, 0, 4)],
    )
    // 56–63 lie between: the left hand takes 56–59, the right 60–63.
    expect(of(out, 'left')?.hi.map((p) => p.key)).toEqual([59, 59])
    expect(of(out, 'right')?.lo.map((p) => p.key)).toEqual([60, 60])
    expect(keyBeats).toEqual({ shared: 0, crossing: 0, other: 0 })
  })

  it('holds its split point for a quarter beat: no tooth shorter than that (review round 7)', () => {
    // The right hand's 62 lasts only a tenth of a beat between two 64s: the split stays put.
    const right = [n(64, 0, 1), n(62, 1, 1.1), n(64, 1.1, 4)]
    const { out, keyBeats } = carve(
      [box('right', 58, 67, 0, 4), box('left', 50, 63, 0, 4)],
      right,
      [n(55, 0, 4)],
    )
    expect(of(out, 'left')?.hi.map((p) => p.key)).toEqual([59, 59])
    expect(of(out, 'right')?.lo.map((p) => p.key)).toEqual([60, 60])
    expect(keyBeats).toEqual({ shared: 0, crossing: 0, other: 0 })
    // Held a beat, it moves the split as before.
    const held = carve(
      [box('right', 58, 67, 0, 4), box('left', 50, 63, 0, 4)],
      [n(64, 0, 1), n(62, 1, 2), n(64, 2, 4)],
      [n(55, 0, 4)],
    )
    expect(new Set(of(held.out, 'left')?.hi.map((p) => p.key))).toEqual(new Set([59, 58]))
  })

  it('ends when the hands swap sides for a moment around the same split key', () => {
    // 55 and 64 change hands for a tenth of a beat: the split (59) is the same on both sides of
    // the swap, but the lower hand isn't, so the short run has nothing of its own to take.
    const right = [n(64, 0, 1), n(55, 1, 1.1), n(64, 1.1, 4)]
    const left = [n(55, 0, 1), n(64, 1, 1.1), n(55, 1.1, 4)]
    const { out } = carve([box('right', 50, 67, 0, 4), box('left', 50, 67, 0, 4)], right, left)
    expect(out).toHaveLength(2)
  }, 2000)

  it('leaves only the keys between crossing notes covered by both, never cutting a note', () => {
    const right = [n(60, 0, 2), n(67, 0, 2)]
    const left = [n(55, 0, 2), n(63, 0, 2)]
    const { out, keyBeats } = carve(
      [box('right', 57, 67, 0, 2), box('left', 50, 65, 0, 2)],
      right,
      left,
    )
    expect(of(out, 'left')?.hi.map((p) => p.key)).toEqual([63, 63])
    expect(of(out, 'right')?.lo.map((p) => p.key)).toEqual([60, 60])
    expect(keyBeats).toEqual({ shared: 0, crossing: 4 * 2, other: 0 })
  })

  it('steps where the other hand’s notes change, and only there', () => {
    // The left hand climbs from C3 to G3 in beat 2; the right hand plays C4.
    const { out } = carve(
      [box('right', 55, 67, 0, 4), box('left', 45, 60, 0, 4)],
      [n(60, 0, 4)],
      [n(48, 0, 2), n(55, 2, 4)],
    )
    const lo = of(out, 'right')?.lo ?? []
    expect([edgeAt(lo, BEAT), edgeAt(lo, 3 * BEAT)]).toEqual([55, 58])
    const hi = of(out, 'left')?.hi ?? []
    expect([edgeAt(hi, BEAT), edgeAt(hi, 3 * BEAT)]).toEqual([54, 57])
  })

  it('carves nothing where only one hand has an outline', () => {
    const outlines = [box('right', 48, 72, 0, 4)]
    expect(carve(outlines, [n(60, 0, 4)], []).out).toEqual(outlines)
  })
})
