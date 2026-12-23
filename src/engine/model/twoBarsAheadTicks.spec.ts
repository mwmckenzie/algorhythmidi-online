import { describe, expect, it } from 'vitest'

import { BarMap } from '@/core/timing/BarMap'

import { twoBarsAheadTicks } from './twoBarsAheadTicks'

const map = (events: { tick: number; numerator: number; denominator: number }[]) =>
  BarMap.fromSong({ ppq: 480, durationTicks: 480 * 64, timeSignatureEvents: events }, null)

describe('twoBarsAheadTicks', () => {
  it('is two bars of the meter', () => {
    expect(twoBarsAheadTicks(map([{ tick: 0, numerator: 4, denominator: 4 }]), 0)).toBe(480 * 8)
    expect(twoBarsAheadTicks(map([{ tick: 0, numerator: 3, denominator: 4 }]), 700)).toBe(480 * 6)
  })

  it('follows a meter change in the next bar', () => {
    // Bar 1 in 4/4, bar 2 onward in 3/4.
    const changing = map([
      { tick: 0, numerator: 4, denominator: 4 },
      { tick: 480 * 4, numerator: 3, denominator: 4 },
    ])
    expect(twoBarsAheadTicks(changing, 100)).toBe(480 * 7)
  })

  it('counts the first bars before the song starts (pre-roll)', () => {
    expect(twoBarsAheadTicks(map([{ tick: 0, numerator: 4, denominator: 4 }]), -960)).toBe(480 * 8)
  })
})
