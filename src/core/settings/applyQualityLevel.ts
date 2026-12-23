import { drawnLevel } from '../quality/drawnLevel'
import type { PlayerSettings } from './PlayerSettings'
import { QUALITY_LEVELS, type QualityCost } from './QUALITY_LEVELS'
import type { QualityChoice } from './QualityChoice'
import type { QualityLevel } from './QualityLevel'

type Render = PlayerSettings['render']

/**
 * The render settings with a level chosen and its settings applied. Auto takes the probed
 * level's (`auto`), High until the probe has said.
 */
export function applyQualityLevel(
  render: Render,
  choice: QualityChoice,
  auto: QualityLevel = 'high',
): Render {
  return { ...render, quality: choice, ...QUALITY_LEVELS[drawnLevel(choice, auto)].cost }
}

/**
 * True when a level's setting was changed after it was chosen ("Balanced · modified"); under
 * Auto, against the probed level (`auto`).
 */
export function isQualityModified(render: Render, auto: QualityLevel = 'high'): boolean {
  const cost = QUALITY_LEVELS[drawnLevel(render.quality, auto)].cost
  return (Object.keys(cost) as (keyof QualityCost)[]).some((key) => render[key] !== cost[key])
}
