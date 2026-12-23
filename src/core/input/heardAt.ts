/** What AudioContext.getOutputTimestamp() gives: one moment on both clocks. */
export interface OutputStamp {
  /** Audio clock, seconds. */
  readonly contextTime?: number
  /** The page's clock (performance.now's), ms. */
  readonly performanceTime?: number
}

/** More than any output's latency: the stamp is from before the sound was paused. */
const STALE_SEC = 1

/**
 * The audio time the player was hearing at `atMs` on the page's clock, in seconds.
 *
 * getOutputTimestamp() says which audio is at the speakers now, so the output latency is already
 * in it: NEVER subtract the latency again here (measured in milestone 17: every note would be about
 * 40 ms off). Only where the browser gives no stamp (missing, or zeros until sound has run) does
 * `audibleNow` stand in: currentTime − outputLatency, read at `nowMs`.
 *
 * A stamp far from that (the sound just woke up and hasn't reported since) isn't believed either.
 */
export function heardAt(
  atMs: number,
  stamp: OutputStamp | null,
  fallback: { readonly audibleNow: number; readonly nowMs: number },
): number {
  const { contextTime = 0, performanceTime = 0 } = stamp ?? {}
  const estimate = fallback.audibleNow + (atMs - fallback.nowMs) / 1000
  if (contextTime <= 0 || performanceTime <= 0) return estimate
  const heard = contextTime + (atMs - performanceTime) / 1000
  return Math.abs(heard - estimate) < STALE_SEC ? heard : estimate
}
