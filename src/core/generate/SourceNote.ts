import type { Hand } from '../hands/Hand'

/** A note of the source song as the generator sees it. */
export interface SourceNote {
  readonly midi: number
  readonly start: number
  readonly length: number
  readonly velocity: number
  readonly channel: number
  readonly hand: Hand
}
