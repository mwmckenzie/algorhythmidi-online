import { balanceScales } from './balanceScales'
import type { HandWindow } from './HandWindow'
import type { OnsetGroup } from './OnsetGroup'
import { ROLLING_COSTS } from './ROLLING_COSTS'
import { OUTLINE_RULES } from './OUTLINE_RULES'
import { reachWindow } from './reachWindow'
import type { RollingSettings } from './RollingSettings'
import { transitionKind } from './transitionKind'

/**
 * What going from `from` to `to` at `group` costs (milestone 11.5): a reshape costs its change
 * of width; a glide step its distance; a move a fixed cost plus its distance, cheaper when the
 * hand was free before the group and dearer under legato. A moving hand takes its new shape on
 * the way: no shape cost.
 *
 * Staying (or reshaping) while the cage reaches one way for `previous` and the other way for
 * `group` within the beats an outline holds wide (OUTLINE_RULES.holdBeats), wider together than the maximum stretch, is a move the hand makes
 * without one being drawn: it costs a legato move (review round 5, the octave ceiling), so the
 * planner draws the move instead. A glide follows its notes, so it's exempt.
 */
export function transitionCost(
  from: HandWindow,
  to: HandWindow,
  group: OnsetGroup,
  settings: RollingSettings,
  previous?: OnsetGroup,
): number {
  const kind = transitionKind(from, to, group.sinceBeats)
  const hidden = () => {
    if (previous === undefined || group.sinceBeats > OUTLINE_RULES.holdBeats) return 0
    const a = reachWindow(from, previous)
    const b = reachWindow(to, group)
    const span = Math.max(a.hi, b.hi) - Math.min(a.lo, b.lo)
    const allowed = Math.max(settings.maxStretch, a.hi - a.lo, b.hi - b.lo)
    return span > allowed
      ? ROLLING_COSTS.moveFixed * ROLLING_COSTS.legatoFactor * balanceScales(settings.balance).move
      : 0
  }
  if (kind === 'same') return hidden()
  if (kind === 'reshape') {
    return ROLLING_COSTS.shape * Math.abs(to.hi - to.lo - (from.hi - from.lo)) + hidden()
  }
  const distance = Math.abs(to.lo + to.hi - (from.lo + from.hi)) / 2
  if (kind === 'glide') {
    return ROLLING_COSTS.glidePerSemitone * distance * Math.min(1, group.sinceBeats)
  }
  const free = Math.min(1, group.freeBeats / ROLLING_COSTS.freeFullBeats)
  const timing =
    ROLLING_COSTS.legatoFactor + (ROLLING_COSTS.freeFactor - ROLLING_COSTS.legatoFactor) * free
  const move = ROLLING_COSTS.moveFixed + ROLLING_COSTS.movePerSemitone * distance
  return move * timing * balanceScales(settings.balance).move
}
