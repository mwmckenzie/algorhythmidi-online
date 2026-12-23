/** One file of the build the service worker keeps (milestone 16): its URL and content hash. */
export interface PrecacheEntry {
  readonly url: string
  /** contentHash() of its bytes: the install checks every file it fetches against it. */
  readonly hash: string
}
