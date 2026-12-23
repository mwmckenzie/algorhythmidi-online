/** The sustain pedal (CC64) on the player's MIDI keyboard. */
export interface InputPedal {
  /** 0–127; from PEDAL_DOWN up it sustains. */
  readonly value: number
  /** The message's own timestamp, in ms on the page's clock (performance.now's). */
  readonly atMs: number
}

/** The MIDI standard's threshold: 64 and above is down. */
export const PEDAL_DOWN = 64
