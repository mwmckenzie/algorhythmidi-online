// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { CageOutline } from './CageOutline'
import { playedRanges } from './playedRanges'

const box = (start: number, end: number): CageOutline => ({
  hand: 'right',
  start,
  end,
  lo: [{ tick: start, key: 50 }],
  hi: [{ tick: start, key: 80 }],
})
const n = (midi: number, startTick: number, endTick: number) => ({ midi, startTick, endTick })

describe('playedRanges', () => {
  it('gives what the hand holds, and between notes its nearest notes either side', () => {
    const ranges = playedRanges(
      [n(60, 0, 100), n(64, 0, 100), n(67, 200, 300)],
      [box(0, 300)],
      () => Infinity,
      [0, 100, 200, 300],
    )
    expect(ranges).toEqual([
      { lo: 60, hi: 64 },
      { lo: 60, hi: 67 },
      { lo: 67, hi: 67 },
    ])
  })

  it('never reaches into another outline, and is null outside the outlines', () => {
    const ranges = playedRanges(
      [n(60, 0, 100), n(72, 200, 300)],
      [box(0, 150), box(150, 300)],
      () => Infinity,
      [0, 100, 150, 200, 300, 400],
    )
    expect(ranges).toEqual([
      { lo: 60, hi: 60 },
      { lo: 60, hi: 60 },
      { lo: 72, hi: 72 },
      { lo: 72, hi: 72 },
      null,
    ])
  })

  it('stops a note when the hand lets go of it', () => {
    const held = n(48, 0, 300)
    const ranges = playedRanges(
      [held, n(60, 100, 300)],
      [box(0, 300)],
      (x) => (x === held ? 100 : Infinity),
      [0, 100, 300],
    )
    expect(ranges).toEqual([
      { lo: 48, hi: 48 },
      { lo: 60, hi: 60 },
    ])
  })
})
