import type { PlayerSettings } from '../settings/PlayerSettings'
import { QUALITY_LEVELS, type QualityCost } from '../settings/QUALITY_LEVELS'
import type { QualityLevel } from '../settings/QualityLevel'

/**
 * The settings as "changed" and reset see them under Auto (milestone 11 Phase 3b): a detail at
 * the value Auto's level (`base`) gives it counts as unchanged, as if at the default, and only a
 * hand change shows. Other choices are returned as they are.
 */
export function autoAsDefaults(settings: PlayerSettings, base: QualityLevel): PlayerSettings {
  const render = settings.render
  if (render.quality !== 'auto' || base === 'high') return settings
  const from = QUALITY_LEVELS[base].cost
  const to = QUALITY_LEVELS.high.cost
  const seen: Record<string, unknown> = { ...render }
  for (const key of Object.keys(from) as (keyof QualityCost)[]) {
    if (render[key] === from[key]) seen[key] = to[key]
  }
  return { ...settings, render: seen as PlayerSettings['render'] }
}
