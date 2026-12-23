import { describe, expect, it } from 'vitest'

import { applyQualityLevel } from '../settings/applyQualityLevel'
import { DEFAULT_SETTINGS } from '../settings/DEFAULT_SETTINGS'
import { autoAsDefaults } from './autoAsDefaults'

describe('autoAsDefaults', () => {
  const auto = {
    ...DEFAULT_SETTINGS,
    render: applyQualityLevel(DEFAULT_SETTINGS.render, 'auto', 'lite'),
  }

  it("reads Auto's details at its level as the defaults, a hand change as a change", () => {
    expect(autoAsDefaults(auto, 'lite').render).toEqual(DEFAULT_SETTINGS.render)
    const tweaked = { ...auto, render: { ...auto.render, particleBudget: 3072 } }
    expect(autoAsDefaults(tweaked, 'lite').render).toEqual({
      ...DEFAULT_SETTINGS.render,
      particleBudget: 3072,
    })
  })

  it('leaves a chosen level alone', () => {
    const lite = { ...DEFAULT_SETTINGS, render: applyQualityLevel(DEFAULT_SETTINGS.render, 'lite') }
    expect(autoAsDefaults(lite, 'lite')).toBe(lite)
  })
})
