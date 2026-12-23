import type { PlayerSettings } from '../settings/PlayerSettings'
import { QUALITY_LEVELS } from '../settings/QUALITY_LEVELS'
import type { QualityLevel } from '../settings/QualityLevel'

/**
 * A level's frame budget in ms (milestone 11 Phase 3b): 33.3 at 30 fps, else 16.7 (60 fps, also
 * on faster screens). The Frame rate setting overrides the level's own rate.
 */
export function budgetMs(
  level: QualityLevel,
  frameRate: PlayerSettings['render']['frameRate'],
): number {
  const rate = frameRate === 'auto' ? QUALITY_LEVELS[level].draw.frameRate : Number(frameRate)
  return rate === 30 ? 1000 / 30 : 1000 / 60
}
