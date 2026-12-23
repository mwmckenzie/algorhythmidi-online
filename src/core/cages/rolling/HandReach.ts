import type { Hand } from '../../hands/Hand'

/**
 * A hand reaching beyond its position for a moment (milestone 11.5, review round 2): the
 * keys the cage stretches to, `lo` to `hi` (the position and the notes it reaches), from the
 * onset to the next one or the notes' end. Drawn as part of the cage, widening briefly.
 */
export interface HandReach {
  readonly hand: Hand
  readonly lo: number
  readonly hi: number
  readonly start: number
  readonly end: number
}
