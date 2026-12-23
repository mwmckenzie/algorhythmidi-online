// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { cachesToDelete } from './cachesToDelete'

describe('cachesToDelete', () => {
  it('removes other builds’ precaches and other sample sets, nothing else', () => {
    const keys = [
      'algo-precache-old',
      'algo-precache-new',
      'algo-samples-splendid-v1',
      'algo-samples-splendid-v0',
      'someone-elses',
    ]
    expect(cachesToDelete(keys, 'algo-precache-new')).toEqual([
      'algo-precache-old',
      'algo-samples-splendid-v0',
    ])
  })
})
