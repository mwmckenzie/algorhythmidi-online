// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { CageOutline } from './CageOutline'
import { stepShortSlopes } from './stepShortSlopes'

const beat = () => 480
const edge = (...points: [number, number][]) => points.map(([tick, key]) => ({ tick, key }))
const outline = (lo: [number, number][], hi: [number, number][]): CageOutline => ({
  hand: 'left',
  start: 0,
  end: 960,
  lo: edge(...lo),
  hi: edge(...hi),
})

describe('stepShortSlopes', () => {
  it('turns slopes a tick long into steps that keep the outline out (Inisheer, bar 20)', () => {
    const out = stepShortSlopes(
      outline(
        [
          [0, 42],
          [478.75, 42],
          [479.25, 40],
          [719.75, 40],
          [720.25, 42],
          [960, 42],
        ],
        [
          [0, 49],
          [478.75, 49],
          [479.25, 55],
          [960, 55],
        ],
      ),
      beat,
    )
    // Going out: the step at the slope's start; coming back in: at its end.
    expect(out.lo).toEqual(
      edge(
        [0, 42],
        [478.75, 42],
        [478.75, 40],
        [479.25, 40],
        [719.75, 40],
        [720.25, 40],
        [720.25, 42],
        [960, 42],
      ),
    )
    expect(out.hi).toEqual(edge([0, 49], [478.75, 49], [478.75, 55], [479.25, 55], [960, 55]))
  })

  it('keeps slopes long enough to draw', () => {
    const o = outline(
      [
        [0, 42],
        [420, 42],
        [540, 40],
        [960, 40],
      ],
      [
        [0, 49],
        [960, 49],
      ],
    )
    expect(stepShortSlopes(o, beat)).toBe(o)
  })
})
