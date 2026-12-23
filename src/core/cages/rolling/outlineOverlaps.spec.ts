// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { Hand } from '../../hands/Hand'
import type { CageOutline } from './CageOutline'
import { outlineOverlaps } from './outlineOverlaps'

const BEAT = 480
const box = (hand: Hand, lo: number, hi: number, start: number, end: number): CageOutline => ({
  hand,
  start: start * BEAT,
  end: end * BEAT,
  lo: [{ tick: start * BEAT, key: lo }],
  hi: [{ tick: start * BEAT, key: hi }],
})
const n = (midi: number, from: number, to: number) => ({
  midi,
  startTick: from * BEAT,
  endTick: to * BEAT,
})
const run = (
  outlines: CageOutline[],
  right: ReturnType<typeof n>[],
  left: ReturnType<typeof n>[],
) =>
  outlineOverlaps(
    outlines,
    { right, left },
    () => Infinity,
    () => BEAT,
  )

describe('outlineOverlaps', () => {
  it('counts keys both outlines cover where neither hand needs them as other', () => {
    const r = run(
      [box('right', 60, 67, 0, 4), box('left', 50, 62, 0, 4)],
      [n(64, 0, 4)],
      [n(55, 0, 4)],
    )
    expect(r.keyBeats).toEqual({ shared: 0, crossing: 0, other: 3 * 4 })
    expect(r.shared).toEqual([])
  })

  it('hatches only a key both hands play, and counts the keys between crossing notes', () => {
    const r = run(
      [box('right', 58, 67, 0, 2), box('left', 55, 64, 0, 2)],
      [n(60, 0, 2), n(67, 0, 2)],
      [n(55, 0, 2), n(60, 0, 1), n(64, 1, 2)],
    )
    // Beat 1: 60 shared, 58–59 and 61–64 other; beat 2: 60–64 between crossing notes.
    expect(r.shared).toEqual([{ lo: 60, hi: 60, start: 0, end: 2 * BEAT }])
    expect(r.keyBeats).toEqual({ shared: 2, crossing: 4, other: 2 + 4 + 2 })
  })
})
