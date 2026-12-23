import { drawnLevel } from '../quality/drawnLevel'
import type { PlayerSettings } from './PlayerSettings'
import { QUALITY_LEVELS } from './QUALITY_LEVELS'

/** The frame cap's interval in ms, or null for the display's rate (milestone 11 Phase 3). */
export function frameCapMs(render: PlayerSettings['render']): number | null {
  const fps =
    render.frameRate === 'auto'
      ? QUALITY_LEVELS[drawnLevel(render.quality)].draw.frameRate
      : Number(render.frameRate)
  return fps === 'display' ? null : 1000 / fps
}
