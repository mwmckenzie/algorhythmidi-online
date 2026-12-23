import { describe, expect, it } from 'vitest'

import { fitOctaves } from './fitOctaves'

describe('fitOctaves', () => {
  it('runs from the C at or below the lowest note to the C at or above the highest', () => {
    // G2 (43) to B5 (83): C2 (36) to C6 (84).
    expect(fitOctaves([43, 60, 83])).toEqual({ low: 36, high: 84 })
    // A song ending on a C keeps that C as the top.
    expect(fitOctaves([48, 72])).toEqual({ low: 48, high: 72 })
  })

  it('shows at least two octaves, growing upward, then downward at the top of the keyboard', () => {
    expect(fitOctaves([60, 64, 67])).toEqual({ low: 60, high: 84 })
    expect(fitOctaves([100, 104])).toEqual({ low: 84, high: 108 })
  })

  it('stays within A0 and C8', () => {
    expect(fitOctaves([21, 108])).toEqual({ low: 21, high: 108 })
    expect(fitOctaves([22, 30])).toEqual({ low: 21, high: 36 })
  })

  it('leaves a song without notes on the whole keyboard', () => {
    expect(fitOctaves([])).toBeNull()
  })
})
