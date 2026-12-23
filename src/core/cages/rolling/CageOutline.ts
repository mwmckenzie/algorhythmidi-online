import type { Hand } from '../../hands/Hand'
import type { OutlinePoint } from './OutlinePoint'

/**
 * One continuous outline of a hand's cage between two moves (milestone 11.5, review round 3,
 * "Rolling, simplified"): its low and high edges, each a line through its points in time order
 * from `start` to `end`, enclosing every note the hand plays there, reaches included. Inside
 * it, the hand's positions are its comfortable part; the rest is reached.
 */
export interface CageOutline {
  readonly hand: Hand
  readonly start: number
  readonly end: number
  readonly lo: readonly OutlinePoint[]
  readonly hi: readonly OutlinePoint[]
}
