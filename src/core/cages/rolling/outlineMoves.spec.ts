// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { outlineMoves } from './outlineMoves'

describe('outlineMoves', () => {
  it('joins a ribbon to the outlines’ edges where it leaves and arrives', () => {
    const edge = (tick0: number, tick1: number, key: number) => [
      { tick: tick0, key },
      { tick: tick1, key },
    ]
    const outlines = [
      { hand: 'left' as const, start: 0, end: 100, lo: edge(0, 100, 40), hi: edge(0, 100, 52) },
      {
        hand: 'left' as const,
        start: 120,
        end: 200,
        lo: edge(120, 200, 55),
        hi: edge(120, 200, 60),
      },
    ]
    const move = {
      hand: 'left' as const,
      from: { lo: 45, hi: 50 },
      to: { lo: 55, hi: 60 },
      start: 100,
      end: 120,
    }
    expect(outlineMoves(outlines, [move])).toEqual([
      { ...move, from: { lo: 40, hi: 52 }, to: { lo: 55, hi: 60 } },
    ])
  })
})
