import type { DrawnFill } from './DrawnFill'
import type { NoteFill } from './NoteFill'
import { QUALITY_LEVELS } from './QUALITY_LEVELS'
import type { QualityLevel } from './QualityLevel'

/** The four heavy fills' fallbacks: one cheap pass each, no cell or ripple loop. */
const HEAVY: Readonly<Partial<Record<NoteFill, DrawnFill>>> = {
  smoke: 'smokeLite',
  liquid: 'liquidLite',
  crystal: 'crystalLite',
  bubbles: 'bubblesLite',
}

/** Minimal draws Solid and Gradient only: the bodied fills become Gradient, the rest Solid. */
const BASIC: { readonly [F in NoteFill]: 'solid' | 'gradient' } = {
  solid: 'solid',
  gradient: 'gradient',
  hotCore: 'gradient',
  outline: 'solid',
  neon: 'gradient',
  stripes: 'solid',
  smoke: 'gradient',
  crystal: 'gradient',
  bubbles: 'gradient',
  liquid: 'gradient',
}

/**
 * The fill a level draws for a look's fill (plan `docs/milestones/m11-phase3-plan.md` §3): all
 * of them at Ultra and High, the heavy four's fallbacks at Balanced, every fallback at Lite (Neon
 * drawn flat), Solid and Gradient only at Minimal. Used for notes and all three cages.
 */
export function fallbackFill(fill: NoteFill, level: QualityLevel): DrawnFill {
  switch (QUALITY_LEVELS[level].draw.fills) {
    case 'all':
      return fill
    case 'heavyFallback':
      return HEAVY[fill] ?? fill
    case 'fallback':
      return fill === 'neon' ? 'neonFlat' : (HEAVY[fill] ?? fill)
    case 'basic':
      return BASIC[fill]
  }
}
