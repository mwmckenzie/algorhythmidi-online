/**
 * A piece of a hand's cage as drawn (milestone 11.5): keys `lo` to `hi` (inclusive) from tick
 * `start` to `end`, flat, or sloping linearly to `toLo`/`toHi` at `end`.
 */
export interface CageSpan {
  readonly lo: number
  readonly hi: number
  readonly start: number
  readonly end: number
  readonly toLo?: number
  readonly toHi?: number
}
