import type { QualityLevel } from './QualityLevel'

/**
 * What each level says (mockup QGQuality): `hint` under its name in the Quality select, `does`
 * after its name in the line under it ("Balanced: quarter-resolution bloom, …").
 */
export const QUALITY_LEVEL_TEXT: {
  readonly [L in QualityLevel]: { readonly hint: string; readonly does: string }
} = {
  ultra: { hint: 'full bloom, every effect', does: 'full-resolution bloom and every effect' },
  high: { hint: 'half-resolution bloom', does: 'half-resolution bloom and every effect' },
  balanced: {
    hint: 'quarter bloom, simpler heavy fills',
    does: 'quarter-resolution bloom, simpler Smoke, Liquid, Crystal and Bubbles',
  },
  lite: {
    hint: 'soft glow, simple fills, 30 fps',
    does: 'soft glow instead of bloom, simpler fills and heads, 30 fps',
  },
  minimal: {
    hint: 'no glow, plain fills, 30 fps',
    does: 'no glow, plain fills, simple heads and cages, 30 fps',
  },
}
