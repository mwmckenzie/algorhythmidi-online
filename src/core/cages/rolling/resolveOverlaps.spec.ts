// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { HandMove } from './HandMove'
import type { HandPosition } from './HandPosition'
import type { PlannerNote } from './PlannerNote'
import { resolveOverlaps } from './resolveOverlaps'

const pos = (
  hand: 'right' | 'left',
  lo: number,
  hi: number,
  start: number,
  end: number,
): HandPosition => ({
  hand,
  lo,
  hi,
  start,
  end,
  stretched: false,
})
const n = (midi: number, startTick: number, endTick: number): PlannerNote => ({
  midi,
  startTick,
  endTick,
})

describe('resolveOverlaps', () => {
  it('first uses spare room: the upper hand moves up within what its notes allow', () => {
    // Right plays 66–67 in a 64–69 cage; left needs 60–64 at once.
    const out = resolveOverlaps([pos('right', 64, 69, 0, 100), pos('left', 59, 64, 0, 100)], [], {
      right: [n(66, 0, 100), n(67, 0, 100)],
      left: [n(60, 0, 100), n(64, 0, 100)],
    })
    expect(out.positions.map((p) => [p.lo, p.hi])).toEqual([
      [65, 70],
      [59, 64],
    ])
    expect(out.overlaps).toEqual([])
  })

  it('then delays a move until the other hand has left the keys', () => {
    // Left moves up into 64–69 over 50–70; right holds 65–70 until 60.
    const moves: HandMove[] = [
      { hand: 'left', from: { lo: 52, hi: 57 }, to: { lo: 64, hi: 69 }, start: 50, end: 70 },
    ]
    const out = resolveOverlaps(
      [
        pos('right', 65, 70, 0, 60),
        pos('right', 72, 77, 65, 100),
        pos('left', 52, 57, 0, 50),
        pos('left', 64, 69, 70, 100),
      ],
      moves,
      {
        right: [n(65, 0, 60), n(70, 0, 60), n(72, 65, 100), n(77, 65, 100)],
        left: [n(52, 0, 50), n(57, 0, 50), n(64, 70, 100), n(69, 70, 100)],
      },
    )
    expect(out.moves.map((m) => [m.start, m.end])).toEqual([[60, 70]])
    expect(out.positions.find((p) => p.hand === 'left' && p.lo === 52)?.end).toBe(60)
    expect(out.overlaps).toEqual([])
  })

  it('otherwise marks the overlap, and never adds a move', () => {
    // Both hands play E4 at once: nothing can move.
    const out = resolveOverlaps([pos('right', 64, 69, 0, 100), pos('left', 59, 64, 0, 100)], [], {
      right: [n(64, 0, 100), n(69, 0, 100)],
      left: [n(59, 0, 100), n(64, 0, 100)],
    })
    expect(out.overlaps).toEqual([{ lo: 64, hi: 64, start: 0, end: 100 }])
    expect(out.moves).toEqual([])
    expect(out.positions.map((p) => [p.lo, p.hi])).toEqual([
      [64, 69],
      [59, 64],
    ])
  })
})
