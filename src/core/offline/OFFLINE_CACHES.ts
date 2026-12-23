/**
 * The service worker's cache names (milestone 16). Each build's precache is its own cache,
 * `algo-precache-<build>`; the samples keep one cache per sample set, so a deploy never fetches
 * them again (only a new set, a new `SAMPLE_SET`, does).
 */
export const OFFLINE_CACHES = {
  precachePrefix: 'algo-precache-',
  samplesPrefix: 'algo-samples-',
  /** The Splendid Grand Piano's files as of milestone 14 (226 a format). */
  sampleSet: 'splendid-v1',
  /** In each precache, written last: a precache without it is half-filled. */
  indexPath: '__precache-index__.json',
  /** On a sample stored by the worker: the app counts samples from the cache with it. */
  cachedHeader: 'x-algo-cached',
} as const
