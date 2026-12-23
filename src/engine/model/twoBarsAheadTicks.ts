import type { BarMap } from '@/core/timing/BarMap'

/**
 * How far the protected zone reaches up the highway (brief decision 131: "at least the next two
 * bars"), in ticks from `tick`: the length of the bar it is in plus the next one's, so a meter
 * change ahead is followed. Before bar 1 (a pickup, pre-roll) the first bars count.
 */
export function twoBarsAheadTicks(barMap: BarMap, tick: number): number {
  const bar = Math.max(barMap.firstBar, barMap.tickToPosition(Math.max(0, tick)).bar)
  return barMap.barEndTick(bar + 1) - barMap.barStartTick(bar)
}
