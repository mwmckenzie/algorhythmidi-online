/**
 * Slack under the cap's interval, so display-frame jitter never skips a frame that's due: at
 * 30 fps a 60 Hz display's second frame (33.3 ms ± 1) draws, a 144 Hz display's fourth (27.8 ms)
 * doesn't.
 */
const SLACK_MS = 5

/**
 * The frame cap (milestone 11 Phase 3): true when a display frame at `now` should be drawn, given
 * when the last one was. A frame skipped this way never delays a note, since every drawn frame
 * reads the position from the audio clock.
 */
export function frameDue(now: number, lastDrawnAt: number | null, capMs: number | null): boolean {
  if (capMs === null || lastDrawnAt === null) return true
  return now - lastDrawnAt >= capMs - Math.min(SLACK_MS, capMs / 4)
}
