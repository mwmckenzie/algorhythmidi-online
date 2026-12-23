import type { Hand } from '../../hands/Hand'

/**
 * A stretch of a cage where the hand plays nothing for a beat or more (milestone 11.5): drawn
 * at the "Carried bars" strength, however long (review round 6: the next cage is backfilled
 * over the rest, so the hand reads as free but waiting there); a resting hand never counts as
 * an overlap.
 */
export interface HandRest {
  readonly hand: Hand
  readonly start: number
  readonly end: number
}
