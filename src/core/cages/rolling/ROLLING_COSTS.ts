/**
 * The planner's raw weights (milestone 11.5), tuned by the review sheet, not exposed as
 * settings. The balance slider scales comfort against movement around these.
 *
 * Review round 2 (leaning towards stretching): a brief stretch to the maximum (about a beat,
 * reshaping out and back) costs clearly less than one move, so two small moves never beat one
 * reach.
 *
 * Review round 5 (look ahead, don't chase): within the maximum stretch, removing a move beats
 * staying near the comfortable span. Holding wide costs a little per semitone and beat, linear,
 * so a cage up to the stretch held for a bar or two costs less than a move (one cage, not two
 * narrow ones with a step between); held for many bars it still loses to a move.
 */
export const ROLLING_COSTS = {
  /** Per beat held, per semitone above the comfortable span. */
  comfort: 0.15,
  /** Per semitone the cage reaches beyond the hand's position, per beat held. */
  reach: 0.2,
  /** Per semitone of width change while the hand stays (a reshape). */
  shape: 0.4,
  /** Each move. */
  moveFixed: 20,
  /** Per semitone the window's centre moves. */
  movePerSemitone: 0.5,
  /** A move's cost with the hand fully free (its notes released)… */
  freeFactor: 0.5,
  /** …and under legato (no free time). */
  legatoFactor: 1.2,
  /** Free time, in beats, from which a move is fully discounted. */
  freeFullBeats: 0.5,
  /**
   * A glide step (a run, a scale): per semitone its centre moves, per beat since the previous
   * onset (a fast run glides cheaply; quarter notes cost more than a move); no fixed cost.
   */
  glidePerSemitone: 3,
  /** Per semitone between the window's centre and what it plays (and plays next). */
  fit: 0.05,
  /** Per semitone of width per group: of two equal windows, the narrower. */
  width: 0.01,
  /**
   * The balance slider's range: at its ends comfort and movement are scaled by its square root
   * (×4) and its inverse, so "prefer moving" still moves now that holding wide is light.
   */
  balanceRange: 16,
} as const
