/** The planner's settings (milestone 11.5; the `handCages` look keys of the same names). */
export interface RollingSettings {
  /** Semitones a hand holds without effort. */
  readonly comfortSpan: number
  /** The widest span a hand covers without moving. */
  readonly maxStretch: number
  /** 0 = prefer moving, 1 = prefer stretching. */
  readonly balance: number
  /** The narrowest cage: never below MIN_CAGE_SPREAD (5), whatever is asked. */
  readonly minWidth: number
}
