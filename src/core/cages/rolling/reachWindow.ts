import type { HandWindow } from './HandWindow'

/**
 * The cage drawn for a hand position at a group (milestone 11.5, review round 2): the
 * position, stretched just enough to reach the group's keys.
 */
export function reachWindow(
  position: HandWindow,
  group: { readonly low: number; readonly high: number },
): HandWindow {
  return { lo: Math.min(position.lo, group.low), hi: Math.max(position.hi, group.high) }
}
