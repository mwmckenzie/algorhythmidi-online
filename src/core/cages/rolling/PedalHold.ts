import type { Hand } from '../../hands/Hand'

/**
 * A note still sounding after its hand let go of it (milestone 11.5, review round 2, point 8):
 * it no longer fits with the hand's new notes, so the pedal holds it from `from` to its `end`.
 * Its tail is drawn outside the cage in the "held by pedal" style; until `from` it is inside.
 */
export interface PedalHold {
  readonly hand: Hand
  readonly id: string
  readonly midi: number
  readonly from: number
  readonly end: number
}
