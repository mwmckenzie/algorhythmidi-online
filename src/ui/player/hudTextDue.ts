/**
 * While playing, the HUD's text (time, bpm) is worked out at most 12 times a second: it changes
 * about once a second, and every DOM change costs style, layout and paint (milestone 11 Phase
 * 1c; Phase 0 measured them at 20 % of the main thread at CPU 4×).
 */
const HUD_TEXT_INTERVAL_MS = 1000 / 12

/** Frame times jitter: without slack a 60 Hz screen would land just short and show 10 a second. */
const SLACK_MS = 4

/** Whether the text is due at `now` (ms), last worked out at `last`. Paused, it always is. */
export function hudTextDue(now: number, last: number, playing: boolean): boolean {
  return !playing || now - last >= HUD_TEXT_INTERVAL_MS - SLACK_MS
}
