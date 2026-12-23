/**
 * Whether a sample's response may be cached (milestone 16): a 200, never a 206 or an error, of
 * the length its header promised. Where the body was compressed in transit the length can't be
 * compared, and a body cut off mid-download fails while it's read instead. Pure.
 */
export function isCompleteSample(response: {
  readonly status: number
  readonly contentLength: string | null
  readonly contentEncoding: string | null
  readonly received: number
}): boolean {
  if (response.status !== 200 || response.received === 0) return false
  const encoded = response.contentEncoding !== null && response.contentEncoding !== 'identity'
  if (encoded || response.contentLength === null) return true
  return Number(response.contentLength) === response.received
}
