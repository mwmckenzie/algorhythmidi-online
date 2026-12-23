import type { StorageStatus } from '@/data/StorageStatus'

import { formatBytes } from './formatBytes'

/**
 * "Storage: persistent · 25.1 MB used" (brief decision 33), with the offline copy's share where
 * the browser says (milestone 16): "… 25.1 MB used, 23.8 MB of it kept offline".
 */
export function formatStorage(status: StorageStatus | null): string {
  if (status === null) return ''
  const persisted =
    status.persisted === null ? 'unknown' : status.persisted ? 'persistent' : 'not persistent'
  const cached =
    status.cached === null || status.cached === 0
      ? ''
      : `, ${formatBytes(status.cached)} of it kept offline`
  const usage = status.usage === null ? '' : ` · ${formatBytes(status.usage)} used${cached}`
  return `Storage: ${persisted}${usage}`
}
