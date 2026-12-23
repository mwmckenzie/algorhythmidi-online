import { describe, expect, it } from 'vitest'

import { applyQualityLevel } from '../settings/applyQualityLevel'
import { DEFAULT_SETTINGS } from '../settings/DEFAULT_SETTINGS'
import { autoRender } from './autoRender'

describe('autoRender', () => {
  const balanced = applyQualityLevel(DEFAULT_SETTINGS.render, 'auto', 'balanced')

  it('at the probed level, draws the stored details at that level', () => {
    expect(autoRender(balanced, 'balanced', 'balanced')).toEqual({
      ...balanced,
      quality: 'balanced',
    })
  })

  it('a step takes the next level details where they are still the probed level', () => {
    const lite = autoRender(balanced, 'balanced', 'lite')
    expect(lite).toMatchObject({
      quality: 'lite',
      bloomResolution: 'off',
      particleBudget: 512,
      shaderDetail: 'minimal',
      maxPixelRatio: 1,
    })
  })

  it('never touches a detail changed by hand', () => {
    const tweaked = { ...balanced, particleBudget: 3072, antialias: 'smaa' as const }
    const lite = autoRender(tweaked, 'balanced', 'lite')
    expect(lite.particleBudget).toBe(3072)
    expect(lite.antialias).toBe('smaa')
    expect(lite.bloomResolution).toBe('off')
  })
})
