/**
 * A file's content hash (milestone 16): the first 16 hex digits of its SHA-256. The build
 * writes it into the service worker's precache list; the worker checks each file it fetches
 * against it, so a CDN still serving the previous version of a file fails the install.
 */
export async function contentHash(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data as BufferSource)
  return [...new Uint8Array(digest).slice(0, 8)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
