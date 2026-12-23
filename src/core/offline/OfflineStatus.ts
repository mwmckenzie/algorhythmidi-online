/** What the service worker holds for this app (milestone 16), as About reports it. */
export interface OfflineStatus {
  /** The worker's build, or null when no worker serves the page. */
  readonly build: string | null
  /** This build's files and the bundled songs, all of them in its precache. */
  readonly precached: boolean
  /** This browser's samples in the sample cache, of how many. */
  readonly samples: { readonly cached: number; readonly total: number }
}
