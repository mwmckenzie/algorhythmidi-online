/** Latency calibration: pressing one key along with notes on the highway (milestone 17). */
export const CALIBRATION = {
  /** The first notes are practice: their presses don't count. */
  practice: 4,
  counted: 8,
  bpm: 90,
  /** Middle C, where every keyboard has a key. */
  midi: 60,
  /** Presses further than this from their middle ask for another try, ms either way. */
  maxSpreadMs: 40,
  /** The input offset's range, ms. */
  minMs: -100,
  maxMs: 200,
} as const
