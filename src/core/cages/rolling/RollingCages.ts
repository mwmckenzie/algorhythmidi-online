import type { CageOutline } from './CageOutline'
import type { CageOverlap } from './CageOverlap'
import type { HandMove } from './HandMove'
import type { HandPosition } from './HandPosition'
import type { HandReach } from './HandReach'
import type { HandRest } from './HandRest'
import type { PedalHold } from './PedalHold'

/** A song's rolling hand cages (milestone 11.5): both hands, in time order per hand. */
export interface RollingCages {
  readonly positions: readonly HandPosition[]
  readonly moves: readonly HandMove[]
  /**
   * Keys both hands play while their outlines overlap (review round 5): drawn shared. Other
   * keys both outlines cover are between crossing notes.
   */
  readonly overlaps: readonly CageOverlap[]
  readonly rests: readonly HandRest[]
  /** Where a hand's cage widens briefly to reach notes beyond its position. */
  readonly reaches: readonly HandReach[]
  /**
   * Ids of notes that force their hand beyond the maximum stretch while the other hand could
   * take them within its comfortable span (review round 2): likely in the wrong hand.
   */
  readonly likelyWrongHand: readonly string[]
  /** Notes the pedal holds after the hand let go of them: their tails are outside the cage. */
  readonly pedalHolds: readonly PedalHold[]
  /**
   * The cage drawn simplified (review round 3): one outline per hand between moves, enclosing
   * every note the hand holds, reaches included.
   */
  readonly outlines: readonly CageOutline[]
}
