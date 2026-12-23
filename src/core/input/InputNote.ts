/** A key pressed or released on the player's MIDI keyboard, after the input settings. */
export interface InputNote {
  readonly midi: number
  /** 1–127 on a press; 0 on a release. */
  readonly velocity: number
  /** The message's own timestamp, in ms on the page's clock (performance.now's). */
  readonly atMs: number
}
