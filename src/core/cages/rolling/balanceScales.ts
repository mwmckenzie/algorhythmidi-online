import { ROLLING_COSTS } from './ROLLING_COSTS'

/**
 * "Prefer moving ↔ prefer stretching" (0–1) as weights (milestone 11.5): at 0 holding a wide
 * shape costs 4× and moving ¼× (review round 5; 2× and ½× before); at 1 the reverse; ×1 both
 * in the middle.
 */
export function balanceScales(balance: number): { comfort: number; move: number } {
  const range = Math.sqrt(ROLLING_COSTS.balanceRange)
  return { comfort: range ** (1 - 2 * balance), move: range ** (2 * balance - 1) }
}
