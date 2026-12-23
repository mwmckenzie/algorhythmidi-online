import type { PlayerSettings } from './PlayerSettings'

type HandCages = PlayerSettings['handCages']

/**
 * The hand cages' cross-setting limit (milestone 11.5): the minimum width is at most the
 * comfortable hand span, so lowering the span takes the minimum width down with it (as the
 * planner reads them, normalizeRollingSettings). Returns the same object when nothing changes.
 */
export function constrainHandCages(cages: HandCages): HandCages {
  const minWidth = Math.min(cages.minWidth, cages.comfortSpan)
  return minWidth === cages.minWidth ? cages : { ...cages, minWidth }
}
