import { OFFLINE_CACHES } from './OFFLINE_CACHES'

/**
 * The caches an activating worker removes (milestone 16): every precache but its own, and
 * every sample cache of another sample set. Caches that aren't the worker's are left alone.
 */
export function cachesToDelete(keys: readonly string[], precache: string): string[] {
  const samples = OFFLINE_CACHES.samplesPrefix + OFFLINE_CACHES.sampleSet
  return keys.filter(
    (k) =>
      (k.startsWith(OFFLINE_CACHES.precachePrefix) && k !== precache) ||
      (k.startsWith(OFFLINE_CACHES.samplesPrefix) && k !== samples),
  )
}
