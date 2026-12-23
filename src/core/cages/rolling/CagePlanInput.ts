import type { Hand } from '../../hands/Hand'
import type { TempoEvent } from '../../song/TempoEvent'
import type { TimeSignatureEvent } from '../../song/TimeSignatureEvent'
import type { MeterOverride } from '../../timing/MeterOverride'
import type { RollingSettings } from './RollingSettings'

/**
 * What the planner needs of a song, as plain data, so it can be sent to the hands worker
 * (milestone 11.5): each note with its hand (hidden notes left out) and its written length
 * (before the pedal), plus the song's timing.
 */
export interface CagePlanInput {
  readonly notes: readonly {
    readonly id: string
    readonly midi: number
    readonly startTick: number
    readonly endTick: number
    readonly hand: Hand
  }[]
  readonly ppq: number
  readonly tempoEvents: readonly TempoEvent[]
  readonly timeSignatureEvents: readonly TimeSignatureEvent[]
  readonly durationTicks: number
  /** The song's first-bar offset (Song.barOneStartTick), when it has one. */
  readonly barOneStartTick?: number
  readonly override: MeterOverride | null
  readonly settings: RollingSettings
  /** A loop region, planned as its own passage from its notes only (null: the whole song). */
  readonly region?: { readonly startTick: number; readonly endTick: number } | null
}
