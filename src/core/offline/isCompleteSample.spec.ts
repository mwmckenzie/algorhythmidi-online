// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { isCompleteSample } from './isCompleteSample'

describe('isCompleteSample', () => {
  const ok = { status: 200, contentLength: '1000', contentEncoding: null, received: 1000 }

  it('keeps a whole 200', () => {
    expect(isCompleteSample(ok)).toBe(true)
    expect(isCompleteSample({ ...ok, contentLength: null })).toBe(true)
  })

  it('never a 206, an error, an empty body or one shorter than promised', () => {
    expect(isCompleteSample({ ...ok, status: 206 })).toBe(false)
    expect(isCompleteSample({ ...ok, status: 404 })).toBe(false)
    expect(isCompleteSample({ ...ok, received: 0 })).toBe(false)
    expect(isCompleteSample({ ...ok, received: 600 })).toBe(false)
  })

  it('doesn’t compare lengths of a body compressed in transit', () => {
    expect(isCompleteSample({ ...ok, contentEncoding: 'gzip', received: 1400 })).toBe(true)
  })
})
