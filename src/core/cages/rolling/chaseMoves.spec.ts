// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { chaseMoves } from './chaseMoves'
import type { HandMove } from './HandMove'

const BAR = 1920
const move = (start: number, end: number): HandMove => ({
  hand: 'right',
  from: { lo: 0, hi: 0 },
  to: { lo: 0, hi: 0 },
  start,
  end,
})
const n = (midi: number, startTick: number) => ({ midi, startTick, endTick: startTick + 100 })

describe('chaseMoves', () => {
  it('counts a second move within a bar when one octave covers both sides of a move', () => {
    const notes = [n(60, 0), n(67, 960), n(72, 1440), n(71, 2000)]
    expect(
      chaseMoves([move(900, 960), move(1400, 1440)], { right: notes, left: [] }, () => BAR, 12),
    ).toBe(1)
  })

  it('ignores moves a bar apart, and moves no stretch could have saved', () => {
    const notes = [n(48, 0), n(62, 960), n(76, 1440), n(90, 2000)]
    const right = { right: notes, left: [] }
    expect(chaseMoves([move(900, 960), move(1400, 1440)], right, () => BAR, 12)).toBe(0)
    expect(chaseMoves([move(900, 960), move(2900, 2960)], right, () => BAR, 12)).toBe(0)
  })
})
