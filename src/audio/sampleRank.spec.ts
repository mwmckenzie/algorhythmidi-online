// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { sampleRank } from './sampleRank'
import { selfHostedPianoPreset } from './selfHostedPianoPreset'

const full = selfHostedPianoPreset('')
const byRank = (rank: (s: string) => number, samples: string[]) =>
  [...samples].sort((a, b) => rank(a) - rank(b))

describe('sampleRank (milestone 14)', () => {
  it("the song's keys first, nearest its middle, then outward from its edges", () => {
    const rank = sampleRank(full, () => ({ low: 60, high: 72 }))
    // MF G3 67, MF E3 64, MF C3 60, MF C2 48, Mf D5 86 (smplr names C4 as C3).
    expect(byRank(rank, ['Mf D5', 'MF C2', 'MF C3', 'MF E3', 'MF G3'])).toEqual([
      'MF G3',
      'MF E3',
      'MF C3',
      'MF C2',
      'Mf D5',
    ])
    // Any sample inside the range comes before any outside.
    expect(rank('MF C4')).toBeLessThan(rank('MF B1'))
  })

  it('without a song, from middle C outward; a song chosen later reorders what is left', () => {
    let range: { low: number; high: number } | null = null
    const rank = sampleRank(full, () => range)
    expect(rank('MF C3')).toBe(0)
    range = { low: 84, high: 96 }
    expect(rank('MF C3')).toBeGreaterThan(rank('Mf C#5'))
  })
})
