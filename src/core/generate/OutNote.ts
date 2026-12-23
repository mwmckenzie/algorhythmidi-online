/** A note of the new song. */
export interface OutNote {
  readonly channel: number
  readonly midi: number
  readonly start: number
  readonly end: number
  readonly velocity: number
}
