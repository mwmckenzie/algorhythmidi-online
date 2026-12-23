// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { contentHash } from './contentHash'

describe('contentHash', () => {
  it('is the first 16 hex digits of the SHA-256, the same for the same bytes', async () => {
    // SHA-256 of "abc".
    expect(await contentHash(new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea')
    expect(await contentHash(new TextEncoder().encode('abc').buffer)).toBe('ba7816bf8f01cfea')
  })

  it('differs for one byte changed', async () => {
    const a = await contentHash(new Uint8Array([1, 2, 3]))
    expect(await contentHash(new Uint8Array([1, 2, 4]))).not.toBe(a)
  })
})
