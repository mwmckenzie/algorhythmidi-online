/** Browser storage state for the Library's status line; null where the browser can't tell. */
export interface StorageStatus {
  readonly persisted: boolean | null
  /** Bytes. */
  readonly usage: number | null
  readonly quota: number | null
  /** Of `usage`, the service worker's caches (milestone 16): the offline copy. Chrome only. */
  readonly cached: number | null
}
