import type { PedalHold } from '@/core/cages/rolling/PedalHold'
import type { Hand } from '@/core/hands/Hand'

import type { PackedCages } from './PackedCages'

/**
 * A song's rolling hand cages ready to draw (milestone 15): planned, built into quads and packed
 * in the cages worker, a loop's own plan already spliced in. The main thread only places them.
 */
export interface RollingCageBuild {
  readonly cages: Readonly<Record<Hand, PackedCages>>
  /** Notes the pedal holds after their hand let go: their tails are drawn outside the cage. */
  readonly pedalHolds: readonly PedalHold[]
  /** The loop whose own plan is inside, or null: the song's plan throughout. */
  readonly loop: { readonly startTick: number; readonly endTick: number } | null
}
