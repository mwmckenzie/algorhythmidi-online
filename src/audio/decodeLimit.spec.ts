// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { decodeLimit } from './decodeLimit'

const CORES = [1, 4, 8, 12, 16, 20, 32, undefined]

describe('decodeLimit (milestone 14)', () => {
  it('while a song plays: a quarter of the cores, between 2 and 6', () => {
    expect(CORES.map((c) => decodeLimit(c, true))).toEqual([2, 2, 2, 3, 4, 5, 6, 2])
  })

  it('otherwise: one per core, up to 12', () => {
    expect(CORES.map((c) => decodeLimit(c, false))).toEqual([2, 4, 8, 12, 12, 12, 12, 4])
  })
})
