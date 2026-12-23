import type { MeterOverride } from './MeterOverride'

/** A song's meter as the player has it: its override, else its first-bar offset (decision 138). */
export interface SongMeter {
  readonly override: MeterOverride | null
  /** A bundled song's barOneStartTick; null for tick 0. */
  readonly barOneStartTick: number | null
}
