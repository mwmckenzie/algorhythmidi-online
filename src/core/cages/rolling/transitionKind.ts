import { GLIDE } from './GLIDE'
import type { HandWindow } from './HandWindow'
import { isReshape } from './isReshape'

/**
 * How a hand goes from `from` to `to` at a group `sinceBeats` after the previous one (11.5):
 * the same window; a reshape (the centre stays); a glide (a small step, onsets less than
 * GLIDE.beats apart); otherwise a move. The costs and the positions use the same answer.
 */
export function transitionKind(
  from: HandWindow,
  to: HandWindow,
  sinceBeats: number,
): 'same' | 'reshape' | 'glide' | 'move' {
  if (from.lo === to.lo && from.hi === to.hi) return 'same'
  if (isReshape(from, to)) return 'reshape'
  const step = Math.max(Math.abs(to.lo - from.lo), Math.abs(to.hi - from.hi))
  return step <= GLIDE.semitones && sinceBeats < GLIDE.beats ? 'glide' : 'move'
}
