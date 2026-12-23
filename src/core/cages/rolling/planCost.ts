import type { HandWindow } from './HandWindow'
import type { OnsetGroup } from './OnsetGroup'
import type { RollingSettings } from './RollingSettings'
import { stateCost } from './stateCost'
import { transitionCost } from './transitionCost'

/** The total cost of holding `windows` (one per group) through `groups` (milestone 11.5). */
export function planCost(
  windows: readonly HandWindow[],
  groups: readonly OnsetGroup[],
  settings: RollingSettings,
): number {
  let total = 0
  groups.forEach((group, i) => {
    const window = windows[i] as HandWindow
    total += stateCost(window, group, groups[i + 1], settings)
    const before = windows[i - 1]
    if (before !== undefined)
      total += transitionCost(before, window, group, settings, groups[i - 1])
  })
  return total
}
