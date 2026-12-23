// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { mulberry32 } from '@/core/bench/mulberry32'
import { DEFAULT_ROLLING_SETTINGS } from '@/core/cages/rolling/DEFAULT_ROLLING_SETTINGS'
import { planRollingCages } from '@/core/cages/rolling/planRollingCages'
import type { RollingCages } from '@/core/cages/rolling/RollingCages'
import type { Note } from '@/core/song/Note'
import { parseMidi } from '@/core/song/parseMidi'
import { BarMap } from '@/core/timing/BarMap'
import { TempoMap } from '@/core/timing/TempoMap'

import type { CageQuad } from './cageQuads'
import { keyLayout } from './keyLayout'
import { KEYBOARD } from './KEYBOARD'
import { rollingBorderFaults } from './rollingBorderFaults'
import { rollingCageQuads } from './rollingCageQuads'

const FAR = 1e4
/** Every .mid in a repo folder, read from disk. */
const folder = (path: string) => {
  const url = new URL(`../../../${path}/`, import.meta.url)
  return readdirSync(url)
    .filter((f) => f.endsWith('.mid'))
    .map((f) => [`${path}/${f}`, new Uint8Array(readFileSync(new URL(f, url)))] as const)
}

const BEAT = 480
const left = (midi: number) => keyLayout()[midi - KEYBOARD.lowest]?.x ?? NaN
const right = (midi: number) => {
  const k = keyLayout()[midi - KEYBOARD.lowest]
  return k === undefined ? NaN : k.x + k.width
}

/** One right-hand outline 60–67 with a bulge to 72 in beat 2, a reshape at beat 2, a move. */
const plan: RollingCages = {
  positions: [
    { hand: 'right', lo: 60, hi: 67, start: 0, end: 2 * BEAT, stretched: false },
    { hand: 'right', lo: 62, hi: 67, start: 2 * BEAT, end: 4 * BEAT, stretched: false },
    { hand: 'right', lo: 72, hi: 79, start: 5 * BEAT, end: 8 * BEAT, stretched: false },
  ],
  moves: [
    {
      hand: 'right',
      from: { lo: 62, hi: 67 },
      to: { lo: 72, hi: 79 },
      start: 4 * BEAT,
      end: 5 * BEAT,
    },
  ],
  overlaps: [{ lo: 55, hi: 57, start: 0, end: BEAT }],
  rests: [{ hand: 'right', start: 3 * BEAT, end: 4 * BEAT }],
  reaches: [],
  likelyWrongHand: [],
  pedalHolds: [],
  outlines: [
    {
      hand: 'right',
      start: 0,
      end: 4 * BEAT,
      lo: [
        { tick: 0, key: 60 },
        { tick: 4 * BEAT, key: 60 },
      ],
      hi: [
        { tick: 0, key: 67 },
        { tick: 900, key: 67 },
        { tick: 1020, key: 72 },
        { tick: 4 * BEAT, key: 72 },
      ],
    },
    {
      hand: 'right',
      start: 5 * BEAT,
      end: 8 * BEAT,
      lo: [
        { tick: 5 * BEAT, key: 72 },
        { tick: 8 * BEAT, key: 72 },
      ],
      hi: [
        { tick: 5 * BEAT, key: 79 },
        { tick: 8 * BEAT, key: 79 },
      ],
    },
  ],
}

describe('rollingCageQuads', () => {
  const quads = rollingCageQuads(plan, 'right', () => BEAT)
  const cages = quads.filter((q) => q.kind === 'cage')

  it('cuts each outline into slices that join, closed only at its ends', () => {
    const first = cages.filter((q) => q.spanStart === 0)
    expect(first[0]?.startTick).toBe(0)
    expect(first[first.length - 1]?.endTick).toBe(4 * BEAT)
    expect(first.slice(1).map((q) => q.startTick)).toEqual(first.slice(0, -1).map((q) => q.endTick))
    expect(first.map((q) => q.openStart)).toEqual(first.map((_, i) => i > 0))
    expect(first.map((q) => q.openEnd)).toEqual(first.map((_, i) => i < first.length - 1))
  })

  it('follows the edges, sloped where they slope', () => {
    const slope = cages.find((q) => q.startTick === 900)
    expect(slope).toMatchObject({ endTick: 1020, x1: right(67), x1End: right(72) })
    expect(slope?.x0).toBe(left(60))
    const last = cages.find((q) => q.endTick === 4 * BEAT && q.spanStart === 0)
    expect(last?.x1End).toBe(right(72))
  })

  it('eases the comfortable position over an eighth of a beat at a reshape', () => {
    const at = (tick: number) => cages.find((q) => q.startTick <= tick && q.endTick > tick)
    expect(at(0)?.inner[0]).toBe(left(60))
    // From an eighth of a beat before the reshape to an eighth after.
    expect(at(2 * BEAT - 60)?.inner[0]).toBe(left(60))
    expect(at(2 * BEAT + 60)?.inner[0]).toBe(left(62))
    // The slice across the reshape eases from one to the other.
    expect(at(2 * BEAT)).toMatchObject({ startTick: 900, endTick: 1020 })
    expect([at(2 * BEAT)?.inner[0], at(2 * BEAT)?.inner[2]]).toEqual([left(60), left(62)])
  })

  it('marks rests as carried', () => {
    expect(cages.filter((q) => q.carried).every((q) => q.startTick >= 3 * BEAT)).toBe(true)
    expect(cages.some((q) => q.carried)).toBe(true)
  })

  it('draws the move as a ribbon from the outline it leaves to the next', () => {
    const ribbon = quads.find((q) => q.kind === 'ribbon')
    expect(ribbon).toMatchObject({
      startTick: 4 * BEAT,
      endTick: 5 * BEAT,
      x0: left(60),
      x1: right(72),
      x0End: left(72),
      x1End: right(79),
    })
  })

  it('draws no ribbon for a move with no free time; the outlines meet with one border', () => {
    const box = (lo: number, hi: number, start: number, end: number) => ({
      hand: 'right' as const,
      start,
      end,
      lo: [
        { tick: start, key: lo },
        { tick: end, key: lo },
      ],
      hi: [
        { tick: start, key: hi },
        { tick: end, key: hi },
      ],
    })
    const meeting: RollingCages = {
      ...plan,
      positions: [],
      rests: [],
      overlaps: [],
      outlines: [box(60, 67, 0, 2 * BEAT), box(64, 72, 2 * BEAT, 4 * BEAT)],
      moves: [
        {
          hand: 'right',
          from: { lo: 60, hi: 67 },
          to: { lo: 64, hi: 72 },
          start: 2 * BEAT,
          end: 2 * BEAT,
        },
      ],
    }
    const out = rollingCageQuads(meeting, 'right', () => BEAT)
    expect(out.filter((q) => q.kind === 'ribbon')).toEqual([])
    const first = out.find((q) => q.startTick === 0)
    const second = out.find((q) => q.startTick === 2 * BEAT)
    // The first outline's end is closed in full; the second leaves that stretch out.
    expect(first).toMatchObject({ openEnd: false })
    expect(first?.endGap).toBeUndefined()
    expect(second).toMatchObject({ openStart: false, startGap: [left(60), right(67)] })
  })

  it('borders a step of an edge along the step only, on the wider side', () => {
    const stepped: RollingCages = {
      ...plan,
      positions: [],
      rests: [],
      overlaps: [],
      moves: [],
      outlines: [
        {
          hand: 'right',
          start: 0,
          end: 2 * BEAT,
          lo: [
            { tick: 0, key: 64 },
            { tick: BEAT, key: 64 },
            { tick: BEAT, key: 60 },
            { tick: 2 * BEAT, key: 60 },
          ],
          hi: [
            { tick: 0, key: 72 },
            { tick: BEAT, key: 72 },
            { tick: BEAT, key: 69 },
            { tick: 2 * BEAT, key: 69 },
          ],
        },
      ],
    }
    const [a, b] = rollingCageQuads(stepped, 'right', () => BEAT)
    // Low edge out at beat 1 (60 from 64): the later slice draws it; high edge in (69 from 72):
    // the earlier one does.
    expect(b?.startGap).toEqual([left(64), 1e4])
    expect(a?.endGap).toEqual([-1e4, right(69)])
  })

  it('draws shared keys with the right hand only', () => {
    expect(quads.filter((q) => q.kind === 'shared')).toHaveLength(1)
    expect(rollingCageQuads(plan, 'left', () => BEAT)).toEqual([])
  })

  describe('every outline piece drawn is closed; touching borders both show (review rounds 6, 7)', () => {
    const faultsOf = (cages: RollingCages, beat: (tick: number) => number) =>
      (['right', 'left'] as const).flatMap((hand) =>
        rollingBorderFaults(rollingCageQuads(cages, hand, beat), KEYBOARD.blackWidth)
          // A split (closed pieces of one outline) is allowed since review round 7.
          .filter((f) => f.kind !== 'split')
          .map((f) => `${hand} ${f.kind} ${f.tick}`),
      )

    /**
     * Sides where the hands' cages touch (the same x, within half a black key) without both
     * borders inset onto their own sides: one would hide the other.
     */
    const bareTouches = (cages: RollingCages, beat: (tick: number) => number) => {
      const of = (hand: 'right' | 'left') =>
        rollingCageQuads(cages, hand, beat).filter((q) => q.kind === 'cage')
      const at = (q: CageQuad, t: number, side: 0 | 1) => {
        const f = (t - q.startTick) / (q.endTick - q.startTick)
        return side === 0 ? q.x0 + (q.x0End - q.x0) * f : q.x1 + (q.x1End - q.x1) * f
      }
      const near = KEYBOARD.blackWidth / 2 + 1e-6
      let bare = 0
      const lefts = of('left')
      for (const r of of('right')) {
        for (const l of lefts) {
          const from = Math.max(r.startTick, l.startTick)
          const to = Math.min(r.endTick, l.endTick)
          if (to <= from) continue
          const m = (from + to) / 2
          // The right hand above (its left side on the left hand's right), or crossed over.
          if (
            Math.abs(at(r, m, 0) - at(l, m, 1)) <= near &&
            (r.inset?.[0] !== 1 || l.inset?.[1] !== 1)
          ) {
            bare++
          }
          if (
            Math.abs(at(l, m, 0) - at(r, m, 1)) <= near &&
            (l.inset?.[0] !== 1 || r.inset?.[1] !== 1)
          ) {
            bare++
          }
        }
      }
      return bare
    }

    it('checks what it should: a missing step, a border inside, a split, a sliver', () => {
      const kinds = (q: CageQuad[]) => rollingBorderFaults(q, 0.5).map((f) => f.kind)
      const slice = (a: number, b: number, x0: number, x1: number): CageQuad => ({
        x0,
        x1,
        x0End: x0,
        x1End: x1,
        inner: [x0, x1, x0, x1],
        kind: 'cage',
        startTick: a,
        endTick: b,
        openStart: a !== 0,
        openEnd: b !== 20,
        spanStart: 0,
        spanEnd: 20,
        carried: false,
        deck: -1,
      })
      expect(kinds([slice(0, 10, 0, 4), slice(10, 20, 0, 4)])).toEqual([])
      // Wider after the cut, the step not bordered: missing.
      expect(kinds([slice(0, 10, 0, 4), slice(10, 20, 0, 6)])).toEqual(['missing'])
      expect(kinds([slice(0, 10, 0, 4), { ...slice(10, 20, 0, 6), startGap: [-FAR, 4] }])).toEqual(
        [],
      )
      // A border across the inside: extra.
      expect(kinds([{ ...slice(0, 10, 0, 4), openEnd: false }, slice(10, 20, 0, 4)])).toEqual([
        'extra',
      ])
      // Two ranges touching nowhere: two closed pieces (a split, allowed).
      expect(
        kinds([
          { ...slice(0, 10, 0, 4), endGap: [FAR, FAR] },
          { ...slice(10, 20, 6, 9), startGap: [FAR, FAR] },
        ]),
      ).toEqual(['split'])
      expect(kinds([slice(0, 10, 0, 0.3), slice(10, 20, 0, 0.3)])).toContain('narrow')
    })

    // One test per file: 45 bundled songs since milestone 12 are too many for one test's limit.
    const files = [...folder('public/songs'), ...folder('test-fixtures/midi')]
    it('finds every bundled song and fixture', () => expect(files.length).toBeGreaterThan(5))

    // 30 s each, though the longest song takes about 2.5 s here: CI runners are slower.
    it.each(files)(
      'holds for %s',
      (name, bytes) => {
        const song = parseMidi(bytes, { fileName: name })
        const barMap = BarMap.fromSong(song, null)
        const cages = planRollingCages(
          song.notes,
          (n) => (n.channel % 2 === 0 ? 'right' : 'left'),
          { tempoMap: new TempoMap(song.ppq, song.tempoEvents), barMap },
          DEFAULT_ROLLING_SETTINGS,
        )
        const beat = (t: number) =>
          barMap.ticksPerBeat(Math.max(barMap.firstBar, barMap.tickToPosition(t).bar))
        expect({ name, faults: faultsOf(cages, beat) }).toEqual({ name, faults: [] })
        expect({ name, bare: bareTouches(cages, beat) }).toEqual({ name, bare: 0 })
      },
      30_000,
    )

    it('holds for random passages', () => {
      const random = mulberry32(611)
      const maps = {
        tempoMap: new TempoMap(480, [{ tick: 0, microsPerQuarter: 500_000 }]),
        barMap: BarMap.fromSong(
          {
            ppq: 480,
            durationTicks: 64 * 4 * 480,
            timeSignatureEvents: [{ tick: 0, numerator: 4, denominator: 4 }],
          },
          null,
        ),
      }
      for (let c = 0; c < 40; c++) {
        const notes: Note[] = []
        for (const channel of [0, 1]) {
          let at = 0
          let key = channel === 0 ? 64 : 52
          for (let i = 0; i < 40; i++) {
            at += [0, 0.25, 0.5, 1, 2][Math.floor(random() * 5)] as number
            key = Math.min(100, Math.max(28, key + Math.round((random() - 0.5) * 14)))
            const length = [0.25, 0.5, 1, 3][Math.floor(random() * 4)] as number
            notes.push({
              id: `${c}:${channel}:${i}`,
              track: 0,
              midi: key,
              channel,
              startTick: Math.round(at * 480),
              endTick: Math.round((at + length) * 480),
              velocity: 80,
            })
          }
        }
        const cages = planRollingCages(
          notes,
          (n) => (n.channel === 0 ? 'right' : 'left'),
          maps,
          DEFAULT_ROLLING_SETTINGS,
        )
        expect({ c, faults: faultsOf(cages, () => 480) }).toEqual({ c, faults: [] })
        expect({ c, bare: bareTouches(cages, () => 480) }).toEqual({ c, bare: 0 })
      }
    })
  })
})
