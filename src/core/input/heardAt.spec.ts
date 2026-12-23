// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { heardAt } from './heardAt'

const FALLBACK = { audibleNow: 4.96, nowMs: 10_000 }

describe('heardAt', () => {
  it("maps the page's clock to what is being heard, with no latency taken off again", () => {
    // Audio time 4.95 s was at the speakers at 9 990 ms.
    const stamp = { contextTime: 4.95, performanceTime: 9990 }
    expect(heardAt(9990, stamp, FALLBACK)).toBeCloseTo(4.95, 9)
    expect(heardAt(9980, stamp, FALLBACK)).toBeCloseTo(4.94, 9)
    expect(heardAt(10_020, stamp, FALLBACK)).toBeCloseTo(4.98, 9)
  })

  it("doesn't believe a stamp from before the sound woke up", () => {
    expect(heardAt(10_000, { contextTime: 4.9, performanceTime: 2000 }, FALLBACK)).toBe(4.96)
  })

  it('falls back to currentTime − outputLatency where there is no stamp', () => {
    for (const stamp of [null, {}, { contextTime: 0, performanceTime: 0 }]) {
      expect(heardAt(10_000, stamp, FALLBACK)).toBeCloseTo(4.96, 9)
      expect(heardAt(9995, stamp, FALLBACK)).toBeCloseTo(4.955, 9)
    }
  })
})
