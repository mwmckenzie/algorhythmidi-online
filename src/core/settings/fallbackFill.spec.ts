// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { fallbackFill } from './fallbackFill'
import type { NoteFill } from './NoteFill'
import { QUALITY_LEVEL_ORDER } from './QUALITY_LEVELS'

const FILLS: readonly NoteFill[] = [
  'solid',
  'gradient',
  'hotCore',
  'outline',
  'neon',
  'stripes',
  'smoke',
  'crystal',
  'bubbles',
  'liquid',
]

describe('fallbackFill (plan §3)', () => {
  it('every fill at every level, as the plan lists', () => {
    const table = Object.fromEntries(
      FILLS.map((fill) => [fill, QUALITY_LEVEL_ORDER.map((level) => fallbackFill(fill, level))]),
    )
    expect(table).toEqual({
      solid: ['solid', 'solid', 'solid', 'solid', 'solid'],
      gradient: ['gradient', 'gradient', 'gradient', 'gradient', 'gradient'],
      hotCore: ['hotCore', 'hotCore', 'hotCore', 'hotCore', 'gradient'],
      outline: ['outline', 'outline', 'outline', 'outline', 'solid'],
      neon: ['neon', 'neon', 'neon', 'neonFlat', 'gradient'],
      stripes: ['stripes', 'stripes', 'stripes', 'stripes', 'solid'],
      smoke: ['smoke', 'smoke', 'smokeLite', 'smokeLite', 'gradient'],
      crystal: ['crystal', 'crystal', 'crystalLite', 'crystalLite', 'gradient'],
      bubbles: ['bubbles', 'bubbles', 'bubblesLite', 'bubblesLite', 'gradient'],
      liquid: ['liquid', 'liquid', 'liquidLite', 'liquidLite', 'gradient'],
    })
  })

  it('Minimal draws Solid and Gradient only', () => {
    for (const fill of FILLS) expect(['solid', 'gradient']).toContain(fallbackFill(fill, 'minimal'))
  })
})
