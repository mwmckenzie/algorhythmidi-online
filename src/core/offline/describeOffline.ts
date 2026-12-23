import type { OfflineStatus } from './OfflineStatus'

/**
 * About's offline line (milestone 16): "Ready offline" once the build, the songs and every
 * sample of this browser's format are cached; otherwise what's still missing. Pure.
 */
export function describeOffline(status: OfflineStatus | null): {
  readonly ready: boolean
  readonly text: string
} {
  if (status === null || status.build === null) {
    return { ready: false, text: 'Not ready offline: this page isn’t kept offline yet.' }
  }
  const missing = status.samples.total - status.samples.cached
  const parts: string[] = []
  if (!status.precached) parts.push('the app’s files are still downloading')
  if (status.samples.total === 0) parts.push('the piano hasn’t loaded yet')
  else if (missing > 0) {
    parts.push(
      `${missing} of ${status.samples.total} piano samples still to download (they load as the full piano does)`,
    )
  }
  if (parts.length === 0) return { ready: true, text: 'Ready offline' }
  return { ready: false, text: `Not ready offline: ${parts.join('; ')}.` }
}
