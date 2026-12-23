// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { backfillCages } from './backfillCages'
import type { HandPosition } from './HandPosition'
import type { PlannerNote } from './PlannerNote'

const BEAT = 480
const beat = () => BEAT
const position = (lo: number, start: number, end: number): HandPosition => ({
  hand: 'left',
  lo,
  hi: lo + 7,
  start,
  end,
  stretched: false,
})
const move = (start: number, end: number) => ({
  hand: 'left' as const,
  from: { lo: 48, hi: 55 },
  to: { lo: 55, hi: 62 },
  start,
  end,
})
const notes = (...spans: [number, number, number][]) => ({
  right: [],
  left: spans.map(([midi, startTick, endTick]): PlannerNote => ({ midi, startTick, endTick })),
})
const spans = (ps: readonly HandPosition[]) => ps.map((p) => [p.start, p.end])

describe('backfillCages', () => {
  it('joins the cages of a move with less than an eighth of a beat free: no ribbon', () => {
    const out = backfillCages(
      [position(48, 0, 900), position(55, 940, 1920)],
      [move(900, 940)],
      notes([48, 0, 900], [55, 940, 1920]),
      beat,
      0,
    )
    expect(out.moves[0]).toMatchObject({ start: 940, end: 940 })
    expect(spans(out.positions)).toEqual([
      [0, 940],
      [940, 1920],
    ])
  })

  it('keeps a short move whole: its ribbon is all its free time', () => {
    const out = backfillCages(
      [position(48, 0, 880), position(55, 940, 1920)],
      [move(880, 940)],
      notes([48, 0, 880], [55, 940, 1920]),
      beat,
      0,
    )
    expect(out.moves[0]).toMatchObject({ start: 880, end: 940 })
    expect(spans(out.positions)).toEqual([
      [0, 880],
      [940, 1920],
    ])
  })

  it('cuts a long move’s ribbon to half a beat and backfills the next cage, in the rest tint', () => {
    const out = backfillCages(
      [position(48, 0, 480), position(55, 2400, 2880)],
      [move(480, 2400)],
      notes([48, 0, 480], [55, 2400, 2880]),
      beat,
      0,
    )
    expect(out.moves[0]).toMatchObject({ start: 480, end: 720 })
    expect(spans(out.positions)).toEqual([
      [0, 480],
      [720, 2880],
    ])
    expect(out.rests).toEqual([{ hand: 'left', start: 720, end: 2400 }])
  })

  it('backfills the first cage to the start; a sloped piece keeps its slope after a flat wait', () => {
    const glide = { ...position(48, 960, 1440), toLo: 50, toHi: 57 }
    const out = backfillCages([glide], [], notes([48, 960, 1440]), beat, 0)
    expect(out.positions).toEqual([
      { ...position(48, 0, 960) },
      { ...glide, start: 960, end: 1440 },
    ])
    expect(out.rests).toEqual([{ hand: 'left', start: 0, end: 960 }])
  })
})
