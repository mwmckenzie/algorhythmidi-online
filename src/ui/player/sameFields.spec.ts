// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { sameFields } from './sameFields'

describe('sameFields', () => {
  it('compares flat records field by field', () => {
    expect(sameFields({ a: 1, b: 'x' }, { a: 1, b: 'x' })).toBe(true)
    expect(sameFields({ a: 1, b: 'x' }, { a: 2, b: 'x' })).toBe(false)
    expect(sameFields({ a: Number.NaN }, { a: Number.NaN })).toBe(true)
    expect(sameFields<Record<string, number>>({ a: 1 }, { a: 1, b: 2 })).toBe(false)
  })
})
