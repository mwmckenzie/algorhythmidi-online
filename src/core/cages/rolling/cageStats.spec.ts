// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { BarMap } from '../../timing/BarMap'
import { cageStats } from './cageStats'

const BEAT = 480
const bars = BarMap.fromSong(
  {
    ppq: 480,
    durationTicks: 8 * 4 * BEAT,
    timeSignatureEvents: [{ tick: 0, numerator: 4, denominator: 4 }],
  },
  null,
)
const span = (lo: number, hi: number, from: number, to: number) => ({
  lo,
  hi,
  start: from * BEAT,
  end: to * BEAT,
})

describe('cageStats', () => {
  it('measures width, time above comfort, moves per bar, the longest stretch and free moves', () => {
    const stats = cageStats(
      [span(60, 65, 0, 6), span(60, 72, 6, 9), span(70, 75, 9, 16)],
      [
        { start: 9 * BEAT, end: 9 * BEAT },
        { start: 5 * BEAT, end: 6 * BEAT },
      ],
      bars,
      7,
    )
    expect(stats.averageWidth).toBeCloseTo((5 * 6 + 12 * 3 + 5 * 7) / 16)
    expect(stats.aboveComfort).toBeCloseTo(3 / 16)
    expect(stats.movesPerBar).toBe(0.5)
    expect(stats.longestStretchBeats).toBe(3)
    expect(stats.freeMoves).toBe(0.5)
  })

  it('counts By bar’s moves as changes of range, with no move timing', () => {
    const stats = cageStats(
      [span(60, 65, 0, 4), span(60, 65, 4, 8), span(62, 67, 8, 12)],
      null,
      bars,
      7,
    )
    expect(stats.movesPerBar).toBeCloseTo(1 / 3)
    expect(stats.freeMoves).toBeNull()
  })

  it('joins touching cages for the longest stretch, so By bar and Rolling are measured alike', () => {
    const stats = cageStats(
      [span(60, 72, 0, 4), span(60, 72, 4, 8), span(60, 65, 8, 12), span(60, 72, 12, 14)],
      null,
      bars,
      7,
    )
    expect(stats.longestStretchBeats).toBe(8)
  })

  it('counts glide pieces per bar', () => {
    const stats = cageStats(
      [{ ...span(60, 65, 0, 2), toLo: 62, toHi: 67 }, span(62, 67, 2, 8)],
      [],
      bars,
      7,
    )
    expect(stats.glidesPerBar).toBe(0.5)
  })
})
