import { balanceScales } from './balanceScales'
import type { HandWindow } from './HandWindow'
import type { OnsetGroup } from './OnsetGroup'
import { reachWindow } from './reachWindow'
import { ROLLING_COSTS } from './ROLLING_COSTS'
import type { RollingSettings } from './RollingSettings'

const middle = (g: { readonly low: number; readonly high: number }) => (g.low + g.high) / 2

/**
 * What playing `group` from hand position `position` costs (milestone 11.5):
 * - comfort: the cage it stretches to (reachWindow), nothing up to the comfortable span, then
 *   a little per semitone (linear, review round 5: within the stretch a move saved is worth
 *   more than staying narrow), plus a little per semitone it reaches beyond the position,
 *   times the beats it is held;
 * - fit: the position's centre against what it plays, leaning a third towards the next group,
 *   so spare room points ahead (rule 4);
 * - a trace of width, so of two equal positions the narrower wins.
 */
export function stateCost(
  position: HandWindow,
  group: OnsetGroup,
  next: OnsetGroup | undefined,
  settings: RollingSettings,
): number {
  const cage = reachWindow(position, group)
  const over = Math.max(0, cage.hi - cage.lo - settings.comfortSpan)
  const beyond = cage.hi - cage.lo - (position.hi - position.lo)
  const comfort =
    balanceScales(settings.balance).comfort *
    (ROLLING_COSTS.comfort * over + ROLLING_COSTS.reach * beyond) *
    group.holdBeats
  const target = next === undefined ? middle(group) : (2 * middle(group) + middle(next)) / 3
  const fit = ROLLING_COSTS.fit * Math.abs((position.lo + position.hi) / 2 - target)
  return comfort + fit + ROLLING_COSTS.width * (position.hi - position.lo)
}
