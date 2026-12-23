// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { Hand } from '../../hands/Hand'
import type { Note } from '../../song/Note'
import { BarMap } from '../../timing/BarMap'
import { TempoMap } from '../../timing/TempoMap'
import { DEFAULT_ROLLING_SETTINGS } from './DEFAULT_ROLLING_SETTINGS'
import { notesOutsideCage } from './notesOutsideCage'
import { outlineMoves } from './outlineMoves'
import { outlineSpans } from './outlineSpans'
import { planRollingCages } from './planRollingCages'
import type { RollingCages } from './RollingCages'
import { spliceLoopPlan } from './spliceLoopPlan'

const BEAT = 480
const note = (midi: number, from: number, to: number, channel: number): Note => ({
  id: `${channel}:${midi}:${from}`,
  track: 0,
  midi,
  channel,
  startTick: from * BEAT,
  endTick: to * BEAT,
  velocity: 80,
})
const handOf = (n: Note): Hand => (n.channel === 0 ? 'right' : 'left')
const maps = {
  tempoMap: new TempoMap(BEAT, [{ tick: 0, microsPerQuarter: 500_000 }]),
  barMap: BarMap.fromSong(
    {
      ppq: BEAT,
      durationTicks: 16 * 4 * BEAT,
      timeSignatureEvents: [{ tick: 0, numerator: 4, denominator: 4 }],
    },
    null,
  ),
}
/** Two hands moving about over 8 bars. */
const NOTES: Note[] = []
for (let i = 0; i < 32; i++) {
  NOTES.push(note(64 + ((i * 5) % 14), i, i + 1, 0), note(45 + ((i * 3) % 11), i, i + 2, 1))
}
const REGION = { startTick: 8 * BEAT, endTick: 20 * BEAT }
const plan = (region: typeof REGION | null) =>
  planRollingCages(NOTES, handOf, maps, DEFAULT_ROLLING_SETTINGS, region)

/** Notes outside their hand's drawn cage (outlines and ribbons), in [from, to). */
const outside = (cages: RollingCages, from: number, to: number) =>
  (['right', 'left'] as const).flatMap((hand) =>
    notesOutsideCage(
      NOTES.filter((n) => handOf(n) === hand && n.startTick >= from && n.startTick < to).map(
        (n) => ({ ...n, endTick: Math.min(n.endTick, to) }),
      ),
      [
        ...cages.outlines.filter((o) => o.hand === hand).flatMap(outlineSpans),
        ...outlineMoves(cages.outlines, cages.moves)
          .filter((m) => m.hand === hand && m.end > m.start)
          .map((m) => ({
            lo: m.from.lo,
            hi: m.from.hi,
            toLo: m.to.lo,
            toHi: m.to.hi,
            start: m.start,
            end: m.end,
          })),
      ],
      () => Infinity,
    ),
  )

describe('spliceLoopPlan', () => {
  const song = plan(null)
  const loop = plan(REGION)
  const spliced = spliceLoopPlan(song, loop, REGION)

  it("draws the loop's own plan inside the loop and the song's outside, cut at its edges", () => {
    for (const o of spliced.outlines) {
      expect(
        o.end <= REGION.startTick ||
          o.start >= REGION.endTick ||
          (o.start >= REGION.startTick && o.end <= REGION.endTick),
      ).toBe(true)
    }
    const insideOf = (c: RollingCages) =>
      c.outlines.filter((o) => o.start >= REGION.startTick && o.end <= REGION.endTick)
    expect(insideOf(spliced)).toEqual(insideOf(loop))
    // Before the loop: the song's outlines, those running into it cut at its start.
    const whole = song.outlines.filter((o) => o.end <= REGION.startTick)
    for (const o of whole) expect(spliced.outlines).toContainEqual(o)
    for (const o of spliced.outlines.filter((p) => p.end <= REGION.startTick)) {
      expect(song.outlines.some((p) => p.hand === o.hand && p.start === o.start)).toBe(true)
    }
    expect(
      spliced.moves.every(
        (m) =>
          m.end <= REGION.startTick ||
          m.start >= REGION.endTick ||
          (m.start >= REGION.startTick && m.end <= REGION.endTick),
      ),
    ).toBe(true)
  })

  it('keeps every note inside its cage on both sides of the loop edges', () => {
    expect(outside(spliced, REGION.startTick, REGION.endTick)).toEqual([])
    expect(outside(spliced, 0, REGION.startTick)).toEqual([])
  })

  it('is the song plan when the loop covers nothing of it', () => {
    const none = { startTick: 40 * BEAT, endTick: 44 * BEAT }
    expect(spliceLoopPlan(song, plan(none), none).outlines).toEqual(song.outlines)
  })
})
