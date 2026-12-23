import { describe, expect, it, vi } from 'vitest'

import type { CagePlanInput } from '@/core/cages/rolling/CagePlanInput'
import { planSongCages } from '@/core/cages/rolling/planSongCages'
import { spliceLoopPlan } from '@/core/cages/rolling/spliceLoopPlan'
import { packCageQuads } from '@/engine/model/packCageQuads'
import { rollingCageQuads } from '@/engine/model/rollingCageQuads'

import { RollingCageBuilder } from './RollingCageBuilder'

const PPQ = 480
/** Two bars of 4/4: the right hand's scale over the left's chords. */
function input(): CagePlanInput {
  const notes: CagePlanInput['notes'][number][] = []
  for (let i = 0; i < 16; i++) {
    notes.push({
      id: `r${i}`,
      midi: 60 + (i % 8),
      startTick: i * 240,
      endTick: i * 240 + 200,
      hand: 'right',
    })
  }
  for (let i = 0; i < 4; i++) {
    for (const midi of [36, 43, 48]) {
      notes.push({
        id: `l${i}-${midi}`,
        midi: midi + i * 2,
        startTick: i * 960,
        endTick: i * 960 + 900,
        hand: 'left',
      })
    }
  }
  return {
    notes,
    ppq: PPQ,
    tempoEvents: [{ tick: 0, microsPerQuarter: 500_000 }],
    timeSignatureEvents: [{ tick: 0, numerator: 4, denominator: 4 }],
    durationTicks: 3840,
    override: null,
    settings: { comfortSpan: 7, maxStretch: 12, balance: 0.5, minWidth: 5 },
  } as CagePlanInput
}

const beat = () => PPQ

describe('RollingCageBuilder', () => {
  it('builds what the engine built from the plan: both hands’ quads, packed', () => {
    const plan = planSongCages(input())
    const build = new RollingCageBuilder().build('song', input(), null)
    for (const hand of ['right', 'left'] as const) {
      const expected = packCageQuads(rollingCageQuads(plan, hand, beat))
      expect(build.cages[hand].count).toBeGreaterThan(0)
      expect([...build.cages[hand].data]).toEqual([...expected.data])
      expect([...build.cages[hand].ticks]).toEqual([...expected.ticks])
    }
    expect(build.pedalHolds).toEqual(plan.pedalHolds)
    expect(build.loop).toBeNull()
  })

  it('splices a loop’s own plan in, planning the song once for both', () => {
    const plan = vi.fn<typeof planSongCages>(planSongCages)
    const builder = new RollingCageBuilder(plan)
    const region = { startTick: 960, endTick: 1920 }
    builder.build('song', input(), null)
    const build = builder.build('song', input(), region)
    // The song's plan once, then the loop's.
    expect(plan).toHaveBeenCalledTimes(2)
    const spliced = spliceLoopPlan(
      planSongCages(input()),
      planSongCages({ ...input(), region }),
      region,
    )
    expect([...build.cages.right.data]).toEqual([
      ...packCageQuads(rollingCageQuads(spliced, 'right', beat)).data,
    ])
    expect(build.loop).toEqual(region)
  })

  it('plans again under another key', () => {
    const plan = vi.fn<typeof planSongCages>(planSongCages)
    const builder = new RollingCageBuilder(plan)
    builder.build('a', input(), null)
    builder.build('a', input(), null)
    builder.build('b', input(), null)
    expect(plan).toHaveBeenCalledTimes(2)
  })
})
