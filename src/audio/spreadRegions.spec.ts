// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { spreadRegions } from './spreadRegions'

describe('spreadRegions', () => {
  it('covers 0–127, each sample up to the midpoint with the next', () => {
    const regions = spreadRegions([
      { pitch: 23, sample: 'a' },
      { pitch: 27, sample: 'b' },
      { pitch: 29, sample: 'c' },
    ])
    expect(regions.map((r) => r.keyRange)).toEqual([
      [0, 25],
      [26, 28],
      [29, 127],
    ])
    expect(regions.map((r) => r.pitch)).toEqual([23, 27, 29])
  })

  it("matches smplr's own spread of the full piano", async () => {
    const { pianoToPreset } = await import('smplr')
    for (const group of pianoToPreset({ baseUrl: '', decayTime: 0.5, detune: 0 }).groups) {
      const again = spreadRegions(
        group.regions.map((r) => ({ pitch: r.pitch ?? 0, sample: r.sample })),
      )
      expect(again.map((r) => r.keyRange)).toEqual(group.regions.map((r) => r.keyRange))
    }
  })
})
