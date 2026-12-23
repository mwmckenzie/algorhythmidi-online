/** The most samples loading at once while no song plays. */
const IDLE_MOST = 12

/**
 * How many second-pass samples are fetched and decoded at once (milestone 14, brief decision
 * 141). While a song plays, a quarter of the device's cores, between 2 and 6: all at once leaves
 * a slow main thread no room for frames, as every finished decode is handed back to it (round 1:
 * 6 frames in 0.76 s at CPU 4×). Otherwise one per core, up to 12: wider is faster when nothing
 * needs frames (round 2: the limit while stopped doubled the full piano's time at CPU 4×), yet not
 * everything at once, so a press of Play throttles the rest within one batch.
 */
export function decodeLimit(cores: number | undefined, playing: boolean): number {
  const n = cores ?? 4
  if (playing) return Math.min(6, Math.max(2, Math.round(n / 4)))
  return Math.min(IDLE_MOST, Math.max(2, n))
}
