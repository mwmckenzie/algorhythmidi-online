/** The piano's loading options from the address (milestone 14). */
interface SampleOptions {
  readonly countStarts: boolean
}

/**
 * Reads the address's flags, after the `#/…?` of the hash route or in the query before it:
 * `stats=1` counts note starts, so tests can tell that none starts twice across the swap.
 */
export function sampleOptions(
  url: { readonly search: string; readonly hash: string } = location,
): SampleOptions {
  const params = new URLSearchParams(url.search)
  const inHash = url.hash.indexOf('?')
  if (inHash >= 0)
    for (const [k, v] of new URLSearchParams(url.hash.slice(inHash + 1))) params.set(k, v)
  return { countStarts: params.get('stats') === '1' }
}
