import type { PlayerSettings } from '../settings/PlayerSettings'
import { QUALITY_LEVELS, type QualityCost } from '../settings/QUALITY_LEVELS'
import type { QualityLevel } from '../settings/QualityLevel'

type Render = PlayerSettings['render']

/**
 * What the engine draws under Auto (milestone 11 Phase 3b). The stored settings hold the
 * probed level's details (`base`); at another level (`current`, after the governor stepped)
 * every detail still at the base level's value takes the current level's, and a detail changed
 * by hand stays as it is: Auto never touches a hand-changed detail.
 */
export function autoRender(render: Render, base: QualityLevel, current: QualityLevel): Render {
  const from = QUALITY_LEVELS[base].cost
  const to = QUALITY_LEVELS[current].cost
  const stepped: Record<string, unknown> = { ...render, quality: current }
  for (const key of Object.keys(to) as (keyof QualityCost)[]) {
    if (render[key] === from[key]) stepped[key] = to[key]
  }
  return stepped as Render
}
