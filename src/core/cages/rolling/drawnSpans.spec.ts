// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { drawnSpans } from './drawnSpans'
import type { RollingCages } from './RollingCages'

const cages = (extra: Partial<RollingCages>): RollingCages => ({
  positions: [],
  moves: [],
  overlaps: [],
  rests: [],
  reaches: [],
  likelyWrongHand: [],
  pedalHolds: [],
  outlines: [],
  ...extra,
})

describe('drawnSpans', () => {
  it('draws a position at its keys and a reach’s time at the reach’s keys', () => {
    const out = drawnSpans(
      cages({
        positions: [{ hand: 'right', lo: 60, hi: 67, start: 0, end: 100, stretched: false }],
        reaches: [{ hand: 'right', lo: 60, hi: 72, start: 40, end: 50 }],
      }),
      'right',
    )
    expect(out).toEqual([
      { lo: 60, hi: 67, start: 0, end: 40 },
      { lo: 60, hi: 72, start: 40, end: 50 },
      { lo: 60, hi: 67, start: 50, end: 100 },
    ])
  })

  it('keeps a glide piece as it is, and leaves the other hand out', () => {
    const glide = {
      hand: 'right' as const,
      lo: 60,
      hi: 65,
      start: 0,
      end: 10,
      stretched: false,
      toLo: 62,
      toHi: 67,
    }
    const out = drawnSpans(
      cages({
        positions: [glide, { hand: 'left', lo: 40, hi: 45, start: 0, end: 10, stretched: false }],
      }),
      'right',
    )
    expect(out).toEqual([glide])
  })
})
