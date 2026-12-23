import type { AutoStatus } from '../quality/AutoStatus'
import { isQualityModified } from './applyQualityLevel'
import type { PlayerSettings } from './PlayerSettings'
import { QUALITY_LEVEL_TEXT } from './QUALITY_LEVEL_TEXT'
import type { QualityLevel } from './QualityLevel'

const name = (level: QualityLevel) => level.charAt(0).toUpperCase() + level.slice(1)

/**
 * The Device tab's line under Quality: what the level does, and "· modified" once a DETAIL or
 * RESOLUTION setting was changed by hand ("Balanced · modified: quarter-resolution bloom, …").
 * Under Auto (`auto`), the level Auto is at; after a step down, why (mockup QGQuality).
 */
export function qualityLine(
  render: PlayerSettings['render'],
  auto: AutoStatus | null = null,
): string {
  const probed = auto?.probed ?? 'high'
  if (render.quality === 'auto' && auto !== null && auto.current !== auto.probed) {
    return (
      `Playback stuttered, so effects are reduced: ${QUALITY_LEVEL_TEXT[auto.current].does}. ` +
      'Goes back up when stopped and smooth.'
    )
  }
  const level = render.quality === 'auto' ? probed : render.quality
  const head = isQualityModified(render, probed) ? `${name(level)} · modified` : name(level)
  return `${head}: ${QUALITY_LEVEL_TEXT[level].does}.`
}
