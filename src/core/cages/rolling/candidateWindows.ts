import { PIANO_HIGH } from '../PIANO_HIGH'
import { PIANO_LOW } from '../PIANO_LOW'
import type { HandWindow } from './HandWindow'
import type { RollingSettings } from './RollingSettings'

/**
 * The hand positions that can play a group (milestone 11.5, review round 2): comfortable
 * shapes (minimum width to comfortable span) within the 88 keys that reach the group's keys
 * within the maximum stretch (the cage drawn is the position stretched to its notes:
 * reachWindow). A group wider than the stretch is played with a position inside its span.
 */
export function candidateWindows(
  group: { readonly low: number; readonly high: number },
  settings: RollingSettings,
): HandWindow[] {
  const { low, high } = group
  const reach = Math.max(settings.maxStretch, high - low)
  const out: HandWindow[] = []
  for (let width = settings.minWidth; width <= settings.comfortSpan; width++) {
    // Positions whose stretch to the group's keys stays within reach lie in this range.
    const from = Math.max(PIANO_LOW, high - reach)
    const to = Math.min(PIANO_HIGH - width, low + reach - width)
    for (let lo = from; lo <= to; lo++) {
      const hi = lo + width
      if (Math.max(hi, high) - Math.min(lo, low) > reach) continue
      if (high - low > settings.maxStretch && (lo < low || hi > high)) continue
      out.push({ lo, hi })
    }
  }
  return out
}
