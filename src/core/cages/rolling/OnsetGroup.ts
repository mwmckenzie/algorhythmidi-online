import type { PlannerNote } from './PlannerNote'

/**
 * Notes of one hand starting together (within 30 ms, as in the split): the planner's step
 * (milestone 11.5).
 */
export interface OnsetGroup {
  /** The first onset's tick. */
  readonly tick: number
  /** The keys the window must cover: its onsets and the held notes that fit with them. */
  readonly low: number
  readonly high: number
  readonly onsets: readonly PlannerNote[]
  /** Notes still held that the window covers. */
  readonly held: readonly PlannerNote[]
  /**
   * Notes still sounding that don't fit with the onsets within the maximum stretch: the finger
   * let go and the pedal holds them (review round 2), so they don't constrain the window.
   */
  readonly released: readonly PlannerNote[]
  /**
   * Beats the shape is held: to the next group when it comes within a beat, otherwise until
   * its notes end (a rest isn't held).
   */
  readonly holdBeats: number
  /** Beats the hand was free before the onset: 0 when a note it covers is held across it. */
  readonly freeBeats: number
  /** Beats since the previous group's onset (Infinity for the first). */
  readonly sinceBeats: number
}
