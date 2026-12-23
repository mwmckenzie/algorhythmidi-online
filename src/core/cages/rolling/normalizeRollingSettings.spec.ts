// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { normalizeRollingSettings } from './normalizeRollingSettings'

describe('normalizeRollingSettings', () => {
  it('never lets the minimum width below 5, and keeps comfort ≥ minimum ≤ stretch', () => {
    expect(
      normalizeRollingSettings({ minWidth: 2, comfortSpan: 3, maxStretch: 4, balance: 2 }),
    ).toEqual({
      minWidth: 5,
      comfortSpan: 5,
      maxStretch: 5,
      balance: 1,
    })
    expect(
      normalizeRollingSettings({ minWidth: 8, comfortSpan: 6, maxStretch: 12, balance: 0.3 }),
    ).toEqual({
      minWidth: 8,
      comfortSpan: 8,
      maxStretch: 12,
      balance: 0.3,
    })
  })
})
