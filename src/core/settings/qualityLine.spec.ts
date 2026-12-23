// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { autoLabel } from '../quality/autoLabel'
import { applyQualityLevel } from './applyQualityLevel'
import { DEFAULT_SETTINGS } from './DEFAULT_SETTINGS'
import { qualityLine } from './qualityLine'
import { withSetting } from './settingValues'

describe('qualityLine', () => {
  it('says what the level does (mockup QGQuality)', () => {
    const balanced = withSetting(DEFAULT_SETTINGS, 'render.quality', 'balanced')
    expect(qualityLine(balanced.render)).toBe(
      'Balanced: quarter-resolution bloom, simpler Smoke, Liquid, Crystal and Bubbles.',
    )
  })

  it('adds "· modified" after a hand change', () => {
    const high = withSetting(DEFAULT_SETTINGS, 'render.quality', 'high')
    const changed = withSetting(high, 'render.maxPixelRatio', 2)
    expect(qualityLine(changed.render)).toBe(
      'High · modified: half-resolution bloom and every effect.',
    )
  })

  it('under Auto: the probed level, modified against it, and why after a step down', () => {
    const auto = applyQualityLevel(DEFAULT_SETTINGS.render, 'auto', 'balanced')
    const status = { probed: 'balanced', current: 'balanced', checking: false } as const
    expect(qualityLine(auto, status)).toBe(
      'Balanced: quarter-resolution bloom, simpler Smoke, Liquid, Crystal and Bubbles.',
    )
    expect(qualityLine({ ...auto, particleBudget: 4096 }, status)).toMatch(/^Balanced · modified:/)
    expect(qualityLine(auto, { ...status, current: 'lite' })).toBe(
      'Playback stuttered, so effects are reduced: soft glow instead of bloom, simpler fills and ' +
        'heads, 30 fps. Goes back up when stopped and smooth.',
    )
  })
})

describe('autoLabel', () => {
  it('reads "Auto · …" as in the mockup', () => {
    const status = { probed: 'balanced', current: 'balanced', checking: false } as const
    expect(autoLabel(status)).toBe('Balanced on this device')
    expect(autoLabel({ ...status, current: 'lite' })).toBe('Lite for now')
    expect(autoLabel({ ...status, checking: true })).toBe('checking this device…')
  })
})
