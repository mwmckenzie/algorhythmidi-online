// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { describeOffline } from './describeOffline'

describe('describeOffline', () => {
  const ready = { build: 'b', precached: true, samples: { cached: 226, total: 226 } }

  it('is ready with the files, the songs and every sample', () => {
    expect(describeOffline(ready)).toEqual({ ready: true, text: 'Ready offline' })
  })

  it('says how many samples are missing', () => {
    const status = describeOffline({ ...ready, samples: { cached: 200, total: 226 } })
    expect(status.ready).toBe(false)
    expect(status.text).toContain('26 of 226 piano samples')
  })

  it('says when the files are still downloading, or no worker serves the page', () => {
    expect(describeOffline({ ...ready, precached: false }).text).toContain(
      'files are still downloading',
    )
    expect(describeOffline(null).ready).toBe(false)
    expect(describeOffline({ ...ready, build: null }).ready).toBe(false)
  })
})
