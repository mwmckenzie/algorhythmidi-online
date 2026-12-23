import type { Hand } from '../../hands/Hand'

/**
 * Where one hand sits over a span of the song (milestone 11.5, rolling cages): the keys `lo` to
 * `hi` (inclusive, at least the minimum width apart) from tick `start` to `end`. A glide
 * segment slopes: its keys at `end` are `toLo` to `toHi` (review round 2: runs and scales are
 * one continuous shape). `stretched`: wider than the maximum stretch at either end.
 */
export interface HandPosition {
  readonly hand: Hand
  readonly lo: number
  readonly hi: number
  readonly start: number
  readonly end: number
  readonly stretched: boolean
  readonly toLo?: number
  readonly toHi?: number
}
