// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { DEFAULT_SETTINGS } from './DEFAULT_SETTINGS'
import { frameCapMs } from './frameCapMs'
import type { PlayerSettings } from './PlayerSettings'
import type { QualityLevel } from './QualityLevel'
import { withSetting } from './settingValues'

const render = (quality: QualityLevel, frameRate: PlayerSettings['render']['frameRate'] = 'auto') =>
  withSetting(
    withSetting(DEFAULT_SETTINGS, 'render.quality', quality),
    'render.frameRate',
    frameRate,
  ).render

describe('frameCapMs', () => {
  it("Auto is the level's: the display's down to Balanced, 30 fps at Lite and Minimal", () => {
    expect((['ultra', 'high', 'balanced'] as const).map((q) => frameCapMs(render(q)))).toEqual([
      null,
      null,
      null,
    ])
    expect(frameCapMs(render('lite'))).toBeCloseTo(33.33, 2)
    expect(frameCapMs(render('minimal'))).toBeCloseTo(33.33, 2)
  })

  it('60 or 30 by hand applies at any level, and is not "· modified"', () => {
    expect(frameCapMs(render('ultra', '30'))).toBeCloseTo(33.33, 2)
    expect(frameCapMs(render('lite', '60'))).toBeCloseTo(16.67, 2)
  })
})
