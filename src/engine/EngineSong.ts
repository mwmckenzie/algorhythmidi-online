import type { HandCage } from '@/core/cages/HandCage'
import type { Hand } from '@/core/hands/Hand'
import type { HandNote } from '@/core/hands/HandNote'
import type { BarMap } from '@/core/timing/BarMap'

/** What the engine draws for one song. Rebuild it when hands or the meter override change. */
export interface EngineSong {
  /** Hand-assigned notes only: unassigned channels are hidden. */
  readonly notes: readonly HandNote[]
  readonly ppq: number
  readonly barMap: BarMap
  /** Pedal-down spans of the assigned channels (merged by the engine). */
  readonly pedalIntervals: readonly { readonly startTick: number; readonly endTick: number }[]
  readonly endTick: number
  /**
   * The hand cages (milestone 10); in a playlist timeline each carries its song's deck (the
   * crossfade band fades the ending song's).
   */
  readonly handCages: Readonly<Record<Hand, readonly (HandCage & { readonly deck?: number })[]>>
  /**
   * Rolling cages are planned for this song (milestone 11.5) and arrive with setRollingCages;
   * without it (a playlist timeline, for now) the Rolling style draws By bar.
   */
  readonly rolling?: boolean
}
