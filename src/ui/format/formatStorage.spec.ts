import { describe, expect, it } from 'vitest'

import { formatStorage } from './formatStorage'

describe('formatStorage', () => {
  it('says whether storage is persistent and how much is used', () => {
    expect(formatStorage({ persisted: true, usage: 2_100_000, quota: null, cached: null })).toMatch(
      /^Storage: persistent · .* used$/,
    )
  })

  it('names the offline copy’s share where the browser gives it (milestone 16)', () => {
    const line = formatStorage({
      persisted: false,
      usage: 25_000_000,
      quota: null,
      cached: 23_000_000,
    })
    expect(line).toMatch(/^Storage: not persistent · .* used, .* of it kept offline$/)
  })

  it('leaves the share out when nothing is kept offline', () => {
    expect(formatStorage({ persisted: null, usage: 10, quota: null, cached: 0 })).not.toContain(
      'offline',
    )
  })
})
