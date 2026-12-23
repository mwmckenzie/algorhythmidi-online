// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { handPositions } from './handPositions'
import { onsetGroups } from './onsetGroups'
import type { PlannerNote } from './PlannerNote'

const seconds = (tick: number) => tick / 960
const beats = (from: number, to: number) => (to - from) / 480
const TIME = { beat: () => 480, bar: () => 1920 }
const n = (midi: number, from: number, to: number): PlannerNote => ({
  midi,
  startTick: from * 480,
  endTick: to * 480,
})
/** Positions (with a glide's end keys), moves and rests in beats. */
const run = (notes: PlannerNote[], windows: [number, number][]) => {
  const groups = onsetGroups(notes, seconds, beats, 12)
  const out = handPositions(
    'right',
    groups,
    windows.map(([lo, hi]) => ({ lo, hi })),
    12,
    TIME,
  )
  return {
    positions: out.positions.map((p) => [
      p.lo,
      p.hi,
      p.start / 480,
      p.end / 480,
      ...(p.toLo === undefined ? [] : [p.toLo, p.toHi]),
    ]),
    moves: out.moves.map((m) => [m.start / 480, m.end / 480]),
    rests: out.rests.map((r) => [r.start / 480, r.end / 480]),
    reaches: out.reaches.map((r) => [r.lo, r.hi, r.start / 480, r.end / 480]),
  }
}

describe('handPositions', () => {
  it('starts a move when the hand is free: its last note in the old position released', () => {
    expect(
      run(
        [n(60, 0, 1), n(62, 1, 1.5), n(72, 3, 4)],
        [
          [60, 65],
          [60, 65],
          [70, 75],
        ],
      ),
    ).toEqual({
      positions: [
        [60, 65, 0, 1.5],
        [70, 75, 3, 4],
      ],
      moves: [[1.5, 3]],
      rests: [],
      reaches: [],
    })
  })

  it('records a legato move with no length', () => {
    expect(
      run(
        [n(60, 0, 1), n(72, 1, 2)],
        [
          [60, 65],
          [70, 75],
        ],
      ).moves,
    ).toEqual([[1, 1]])
  })

  it('lets a held note the new position covers sound on without holding the move back', () => {
    // 64 rings on into the new position (which covers it); 60 is released at 1.
    const out = run(
      [n(60, 0, 1), n(64, 0, 3), n(69, 2, 3)],
      [
        [60, 65],
        [64, 69],
      ],
    )
    expect(out.moves).toEqual([[1, 2]])
  })

  it('joins a reach (the same position, stretched) without a move; marks a rest of a beat', () => {
    const out = run(
      [n(60, 0, 1), n(62, 3, 4), n(67, 4, 5)],
      [
        [60, 65],
        [60, 65],
        [60, 65],
      ],
    )
    expect(out).toEqual({
      positions: [[60, 65, 0, 5]],
      moves: [],
      rests: [[1, 3]],
      reaches: [[60, 67, 4, 5]],
    })
  })

  it('keeps the move across a longer rest (backfillCages times its ribbon), whole rest tinted', () => {
    const out = run(
      [n(60, 0, 1), n(72, 9, 10)],
      [
        [60, 65],
        [70, 75],
      ],
    )
    expect(out).toEqual({
      positions: [
        [60, 65, 0, 1],
        [70, 75, 9, 10],
      ],
      moves: [[1, 9]],
      rests: [],
      reaches: [],
    })
  })

  it('glides with a fast run: sloped pieces from each last onset to the next, no ribbons', () => {
    const out = run(
      [n(60, 0, 0.25), n(62, 0.25, 0.5), n(64, 0.5, 0.75), n(65, 0.75, 1)],
      [
        [60, 65],
        [60, 65],
        [62, 67],
        [62, 67],
      ],
    )
    expect(out).toEqual({
      positions: [
        [60, 65, 0, 0.25],
        [60, 65, 0.25, 0.5, 62, 67],
        [62, 67, 0.5, 1],
      ],
      moves: [],
      rests: [],
      reaches: [],
    })
  })

  it('moves, not glides, when the onsets are half a beat apart (a slower line)', () => {
    const out = run(
      [n(60, 0, 0.5), n(64, 0.5, 1)],
      [
        [60, 65],
        [62, 67],
      ],
    )
    expect(out.moves).toHaveLength(1)
    expect(out.positions.every((p) => p.length === 4)).toBe(true)
  })

  it('merges a piece shorter than 1/8 beat into a neighbour', () => {
    // A grace note a 32nd before the main note, in a window of its own.
    const out = run(
      [n(59, 0, 0.1), n(64, 0.1, 2)],
      [
        [59, 64],
        [60, 65],
      ],
    )
    expect(out.positions).toEqual([[59, 65, 0, 2]])
  })
})
