// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { constrainHandCages } from './constrainHandCages'
import { DEFAULT_SETTINGS } from './DEFAULT_SETTINGS'
import { settingMax } from './settingMax'
import { withSetting } from './settingValues'

const cages = DEFAULT_SETTINGS.handCages

describe('constrainHandCages', () => {
  it('keeps the minimum width at most the comfortable span', () => {
    expect(constrainHandCages({ ...cages, comfortSpan: 6, minWidth: 8 })).toMatchObject({
      comfortSpan: 6,
      minWidth: 6,
    })
    const fine = { ...cages, comfortSpan: 7, minWidth: 5 }
    expect(constrainHandCages(fine)).toBe(fine)
  })

  it('applies when a setting changes, and caps the minimum width’s slider at the span', () => {
    const wide = withSetting(
      withSetting(DEFAULT_SETTINGS, 'handCages.comfortSpan', 8),
      'handCages.minWidth',
      8,
    )
    expect(wide.handCages.minWidth).toBe(8)
    const narrowed = withSetting(wide, 'handCages.comfortSpan', 6)
    expect(narrowed.handCages).toMatchObject({ comfortSpan: 6, minWidth: 6 })
    expect(settingMax('handCages.minWidth', narrowed)).toBe(6)
    expect(settingMax('handCages.minWidth', wide)).toBe(8)
  })
})
