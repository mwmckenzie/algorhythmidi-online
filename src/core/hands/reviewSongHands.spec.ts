// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { writeMidiFile } from '../midi/writeMidiFile'
import type { BarMap } from '../timing/BarMap'
import { demoCombined } from '../testing/handDemos'
import { reviewSongHands } from './reviewSongHands'

const seen: BarMap[] = []
vi.mock('../cages/rolling/planRollingCages', async (original) => {
  const real = await original<typeof import('../cages/rolling/planRollingCages')>()
  return {
    planRollingCages: (...args: Parameters<typeof real.planRollingCages>) => {
      seen.push(args[2].barMap)
      return real.planRollingCages(...args)
    },
  }
})

const settings = { roles: { '1:3': 'split' as const }, algorithm: 'beam', params: {}, flips: {} }

describe("reviewSongHands: the cages' bars are the player's", () => {
  const bytes = writeMidiFile(demoCombined())

  it('uses the file meter by default', () => {
    seen.length = 0
    reviewSongHands(bytes, settings)
    expect(seen[0]?.hasBarZero).toBe(false)
  })

  it("uses a bundled song's first-bar offset", () => {
    seen.length = 0
    reviewSongHands(bytes, settings, { override: null, barOneStartTick: 240 })
    expect(seen[0]?.barStartTick(1)).toBe(240)
  })

  it('uses a meter override over the offset', () => {
    seen.length = 0
    const override = { timeSignature: { numerator: 3, denominator: 4 }, barOneStartTick: 120 }
    reviewSongHands(bytes, settings, { override, barOneStartTick: 240 })
    expect(seen[0]?.barStartTick(1)).toBe(120)
    expect(seen[0]?.beatsPerBar(1)).toBe(3)
  })
})
