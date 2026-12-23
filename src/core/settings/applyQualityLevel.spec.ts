// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { applyQualityLevel, isQualityModified } from './applyQualityLevel'
import { DEFAULT_SETTINGS, defaultSettings } from './DEFAULT_SETTINGS'
import { QUALITY_LEVEL_ORDER, QUALITY_LEVELS } from './QUALITY_LEVELS'
import { resetGroup } from './settingGroups'
import { isDefaultValue, withSetting } from './settingValues'

const BLOOM = ['off', 'quarter', 'half', 'full']
const DETAIL = ['minimal', 'low', 'medium', 'high']
const FILLS = ['basic', 'fallback', 'heavyFallback', 'all']
const HEADS = ['box', 1, 2]
const GLOW = ['none', 'fake', 'bloom']

describe('quality levels (milestone 11 Phase 3)', () => {
  it('each level is never more than the one above it', () => {
    for (const [i, level] of QUALITY_LEVEL_ORDER.entries()) {
      const above = QUALITY_LEVEL_ORDER[i - 1]
      if (above === undefined) continue
      const [a, b] = [QUALITY_LEVELS[above], QUALITY_LEVELS[level]]
      expect(BLOOM.indexOf(b.cost.bloomResolution)).toBeLessThanOrEqual(
        BLOOM.indexOf(a.cost.bloomResolution),
      )
      expect(b.cost.particleBudget).toBeLessThanOrEqual(a.cost.particleBudget)
      expect(DETAIL.indexOf(b.cost.shaderDetail)).toBeLessThanOrEqual(
        DETAIL.indexOf(a.cost.shaderDetail),
      )
      expect(b.cost.maxPixelRatio).toBeLessThanOrEqual(a.cost.maxPixelRatio)
      expect(FILLS.indexOf(b.draw.fills)).toBeLessThanOrEqual(FILLS.indexOf(a.draw.fills))
      expect(HEADS.indexOf(b.draw.heads)).toBeLessThanOrEqual(HEADS.indexOf(a.draw.heads))
      expect(GLOW.indexOf(b.draw.glow)).toBeLessThanOrEqual(GLOW.indexOf(a.draw.glow))
    }
  })

  it('pins the agreed values (plan §2 and §11)', () => {
    expect(QUALITY_LEVEL_ORDER.map((l) => QUALITY_LEVELS[l].cost.particleBudget)).toEqual([
      4096, 2048, 1024, 512, 256,
    ])
    expect(QUALITY_LEVEL_ORDER.map((l) => QUALITY_LEVELS[l].cost.maxPixelRatio)).toEqual([
      4, 1.5, 1.25, 1, 1,
    ])
    expect(QUALITY_LEVELS.minimal.cost).toMatchObject({
      scaleAuto: false,
      scale: 0.75,
      antialias: 'off',
    })
    expect(QUALITY_LEVEL_ORDER.map((l) => QUALITY_LEVELS[l].cost.antialias)).toEqual([
      'msaa',
      'msaa',
      'msaa',
      'msaa',
      'off',
    ])
    expect(QUALITY_LEVEL_ORDER.map((l) => QUALITY_LEVELS[l].draw.frameRate)).toEqual([
      'display',
      'display',
      'display',
      30,
      30,
    ])
    // Lite draws today's Off (bloom off, 512 particles, minimal shaders), with a fake glow.
    expect(QUALITY_LEVELS.lite.cost).toMatchObject({
      bloomResolution: 'off',
      particleBudget: 512,
      shaderDetail: 'minimal',
    })
  })

  it('choosing a level sets its settings and nothing else', () => {
    const render = applyQualityLevel(DEFAULT_SETTINGS.render, 'ultra')
    expect(render).toEqual({
      ...DEFAULT_SETTINGS.render,
      quality: 'ultra',
      ...QUALITY_LEVELS.ultra.cost,
    })
    expect(isQualityModified(render)).toBe(false)
  })

  it('a hand change afterwards counts as modified, max pixel ratio included', () => {
    expect(
      isQualityModified(withSetting(DEFAULT_SETTINGS, 'render.particleBudget', 3072).render),
    ).toBe(true)
    expect(isQualityModified(withSetting(DEFAULT_SETTINGS, 'render.maxPixelRatio', 2).render)).toBe(
      true,
    )
    expect(isQualityModified(DEFAULT_SETTINGS.render)).toBe(false)
  })

  it('setting the level key (row, reset icon) applies the level', () => {
    const lite = withSetting(DEFAULT_SETTINGS, 'render.quality', 'lite')
    expect(lite.render).toMatchObject(QUALITY_LEVELS.lite.cost)
    // Back to Auto, the default: High's details until the probe has said.
    const back = withSetting(lite, 'render.quality', 'auto')
    expect(back.render).toEqual(DEFAULT_SETTINGS.render)
  })

  it('the defaults are Auto on a desktop and Lite on a tablet, unmodified', () => {
    expect(defaultSettings('desktop').render.quality).toBe('auto')
    expect(defaultSettings('tablet').render.quality).toBe('lite')
    expect(isQualityModified(defaultSettings('desktop').render)).toBe(false)
    expect(isQualityModified(defaultSettings('tablet').render)).toBe(false)
  })

  it('reset and "changed" use the device defaults', () => {
    const tablet = defaultSettings('tablet')
    expect(isDefaultValue('render.quality', 'lite', 'tablet')).toBe(true)
    expect(isDefaultValue('render.quality', 'lite', 'desktop')).toBe(false)
    const ultra = withSetting(tablet, 'render.quality', 'ultra')
    expect(resetGroup(ultra, { kind: 'section', id: 'render' }, 'tablet').settings.render).toEqual(
      tablet.render,
    )
  })
})
