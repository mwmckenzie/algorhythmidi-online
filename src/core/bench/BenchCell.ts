import type { QualityChoice } from '../settings/QualityChoice'
import type { SettingKey } from '../settings/SettingKey'

/** What is played while a cell is measured. `idle` is the player paused. */
export type BenchSegment =
  | 'dense'
  | 'normal'
  | 'light'
  | 'loop'
  | 'crossfade'
  /**
   * The playlist's next song made ready while the first plays (milestone 11 Phase 4): from 14 s
   * before the seam to 1 s before it, so the append, its build and the cage plan fall inside.
   */
  | 'seamAhead'
  | 'pauseResume'
  | 'idle'
  /** The dense stretch with the controls used in turn (milestone 11 Phase 4). */
  | 'controls'

/**
 * `clock`: the audio clock under load (milestone 11 Phase 4, step 1). `auto`: Auto's probe, then
 * playing at Auto, the governor watched (milestone 11 Phase 3b).
 */
/** `seam`: the playlist seam at each level, ahead of it and across it, twice (milestone 11 Phase 4). */
/** `samples`: frame times with and without the piano's second pass loading (milestone 14). */
export type BenchSuite = 'smoke' | 'standard' | 'full' | 'clock' | 'auto' | 'seam' | 'samples'

/** One thing to measure: a look at a quality level over a piece of music. */
export interface BenchCell {
  readonly look: string
  /** A level, or Auto (the `auto` suite). */
  readonly quality: QualityChoice
  readonly segment: BenchSegment
  /** A feature probe's name ("no bloom", "fill smoke"), or null. */
  readonly probe: string | null
  /** Settings on top of the look and level. */
  readonly overrides: Readonly<Partial<Record<SettingKey, unknown>>>
  readonly round: number
  /** Seconds measured, where not the segment's own (SEGMENT_SEC). */
  readonly seconds?: number
  /**
   * The clock suite's halves (milestone 11 Phase 4): false, the app muted as in every other
   * suite (a silent stream); true, playing at the device's volume. Absent elsewhere: muted.
   */
  readonly audible?: boolean
}
