import type { PrecacheEntry } from './PrecacheEntry'

/** An older precache's index: each URL's content hash, by cache name. */
export interface PrecacheIndex {
  readonly cache: string
  readonly files: Readonly<Record<string, string>>
}

/**
 * What an install does for each file of its build (milestone 16): copy it from an older
 * precache that has it with the same hash, or fetch it. A deploy then downloads only what
 * changed. Pure.
 */
export function planPrecache(
  entries: readonly PrecacheEntry[],
  older: readonly PrecacheIndex[],
): {
  readonly copy: readonly { readonly url: string; readonly from: string }[]
  readonly fetch: readonly PrecacheEntry[]
} {
  const copy: { url: string; from: string }[] = []
  const fetch: PrecacheEntry[] = []
  for (const entry of entries) {
    const from = older.find((o) => o.files[entry.url] === entry.hash)
    if (from === undefined) fetch.push(entry)
    else copy.push({ url: entry.url, from: from.cache })
  }
  return { copy, fetch }
}
