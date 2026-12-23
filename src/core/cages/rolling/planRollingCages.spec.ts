// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { mulberry32 } from '../../bench/mulberry32'
import type { Hand } from '../../hands/Hand'
import type { Note } from '../../song/Note'
import { parseMidi } from '../../song/parseMidi'
import { BarMap } from '../../timing/BarMap'
import { TempoMap } from '../../timing/TempoMap'
import { DEFAULT_ROLLING_SETTINGS } from './DEFAULT_ROLLING_SETTINGS'
import { drawnSpans } from './drawnSpans'
import { edgeAt } from './edgeAt'
import type { OutlinePoint } from './OutlinePoint'
import { notesOutsideCage } from './notesOutsideCage'
import { outlineMoves } from './outlineMoves'
import { outlineSpans } from './outlineSpans'
import { planRollingCages } from './planRollingCages'
import type { RollingCages } from './RollingCages'
import type { RollingSettings } from './RollingSettings'
import { SHORTEST_SLOPE_BEATS } from './stepShortSlopes'

const PPQ = 480
const BEAT = PPQ
/** Channel 0 is the right hand, 1 the left, 9 a hidden one. */
const HAND: Record<number, Hand | null> = { 0: 'right', 1: 'left', 9: null }
const handOf = (n: Note) => HAND[n.channel] ?? null

const note = (midi: number, from: number, to: number, channel = 0): Note => ({
  id: `${channel}:${midi}:${from}`,
  track: 0,
  midi,
  channel,
  startTick: Math.round(from * BEAT),
  endTick: Math.round(to * BEAT),
  velocity: 80,
})
const R = (midi: number, from: number, to: number) => note(midi, from, to, 0)
const L = (midi: number, from: number, to: number) => note(midi, from, to, 1)

const maps = (bars = 16) => ({
  tempoMap: new TempoMap(PPQ, [{ tick: 0, microsPerQuarter: 500_000 }]),
  barMap: BarMap.fromSong(
    {
      ppq: PPQ,
      durationTicks: bars * 4 * BEAT,
      timeSignatureEvents: [{ tick: 0, numerator: 4, denominator: 4 }],
    },
    null,
  ),
})
const plan = (notes: readonly Note[], settings: Partial<RollingSettings> = {}, bars = 16) =>
  planRollingCages(notes, handOf, maps(bars), { ...DEFAULT_ROLLING_SETTINGS, ...settings })
/** A hand's positions as [lo, hi, start beat, end beat]. */
const positionsOf = (cages: ReturnType<typeof plan>, hand: Hand) =>
  cages.positions
    .filter((p) => p.hand === hand)
    .map((p) => [p.lo, p.hi, p.start / BEAT, p.end / BEAT])
const movesOf = (cages: ReturnType<typeof plan>, hand: Hand) =>
  cages.moves.filter((m) => m.hand === hand).map((m) => [m.start / BEAT, m.end / BEAT])

/**
 * The hard rule (review round 3): the notes of each hand outside its simplified cage as drawn
 * (outlines and ribbons), each checked until its hand lets go of it.
 */
const outside = <N extends Note>(
  notes: readonly N[],
  handOfNote: (n: N) => Hand | null,
  cages: RollingCages,
) => {
  const letGo = new Map(cages.pedalHolds.map((h) => [h.id, h.from]))
  return (['right', 'left'] as const).flatMap((hand) => {
    const spans = [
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
    ]
    return notesOutsideCage(
      notes.filter((n) => handOfNote(n) === hand),
      spans,
      (n) => letGo.get(n.id) ?? Infinity,
    )
  })
}
/**
 * Review round 6: a hand's time with no cage and no ribbon between its first and last outline
 * (ticks), and its cage time after its last note's end (pedal tails count as the note's).
 */
const gaps = <N extends Note>(
  notes: readonly N[],
  handOfNote: (n: N) => Hand | null,
  cages: RollingCages,
) =>
  (['right', 'left'] as const).map((hand) => {
    const outlines = cages.outlines.filter((o) => o.hand === hand).sort((a, b) => a.start - b.start)
    const ribbons = cages.moves.filter((m) => m.hand === hand)
    let between = 0
    for (let i = 1; i < outlines.length; i++) {
      const a = outlines[i - 1] as (typeof outlines)[number]
      const b = outlines[i] as (typeof outlines)[number]
      const ribbon = ribbons.find((m) => m.start === a.end && m.end === b.start)
      if (b.start !== a.end && ribbon === undefined) between += b.start - a.end
    }
    const lastNote = Math.max(...notes.filter((n) => handOfNote(n) === hand).map((n) => n.endTick))
    const lastCage = Math.max(...outlines.map((o) => o.end))
    return { hand, between, after: outlines.length === 0 ? 0 : Math.max(0, lastCage - lastNote) }
  })
/**
 * Review round 6: outline corners not on whole keys, and places where an outline is under one
 * key wide (hi below lo), on either side of every corner of either edge.
 */
/** `beat`: the beat's length at a tick, as the planner reads it from the song's bar map. */
const narrow = (cages: RollingCages, beat: (tick: number) => number = () => BEAT) => {
  const fractional = cages.outlines.flatMap((o) =>
    [...o.lo, ...o.hi].filter((p) => !Number.isInteger(p.key)),
  ).length
  let under = 0
  // Edge lines too short to draw (review round 6: steps drawn as slopes a tick long).
  let slivers = 0
  for (const o of cages.outlines) {
    for (const edge of [o.lo, o.hi]) {
      for (let i = 1; i < edge.length; i++) {
        const p = edge[i - 1] as OutlinePoint
        const q = edge[i] as OutlinePoint
        const length = q.tick - p.tick
        if (length > 0 && p.key !== q.key && length < beat(p.tick) * SHORTEST_SLOPE_BEATS) slivers++
      }
    }
  }
  for (const o of cages.outlines) {
    for (const t of [...o.lo, ...o.hi].map((p) => p.tick)) {
      for (const after of [false, true]) {
        if (edgeAt(o.hi, t, after) < edgeAt(o.lo, t, after)) under++
      }
    }
  }
  return { fractional, under, slivers }
}
const NO_GAPS = [
  { hand: 'right', between: 0, after: 0 },
  { hand: 'left', between: 0, after: 0 },
]

/** Every .mid in a repo folder, read from disk. */
const folder = (path: string) => {
  const url = new URL(`../../../../${path}/`, import.meta.url)
  return readdirSync(url)
    .filter((f) => f.endsWith('.mid'))
    .map((f) => [`${path}/${f}`, new Uint8Array(readFileSync(new URL(f, url)))] as const)
}

/** The mockup's passage (docs/design/m11-5): three bars of 4/4, both hands. */
const MOCKUP: readonly Note[] = [
  L(48, 0, 2),
  L(55, 2, 3),
  L(52, 3, 3.5),
  L(57, 4, 5),
  L(60, 5, 6),
  L(64, 6, 6.5),
  L(69, 7, 8),
  L(64, 8, 10),
  L(67, 10, 11),
  L(65, 11, 12),
  R(72, 0, 1),
  R(71, 1, 2),
  R(69, 2, 3),
  R(67, 3, 4),
  R(69, 4, 5),
  R(67, 5, 6),
  R(76, 6.5, 7),
  R(77, 7, 8),
  R(76, 8, 9),
  R(74, 9, 10),
  R(72, 10, 11),
  R(74, 11, 12),
]

describe('planRollingCages', () => {
  it('plans the mockup’s passage: moves early in free time, R moves at most once, no overlap', () => {
    // Since review round 2 (leaning towards stretching) the right hand may keep one position
    // and reach (the passage is 10 semitones wide); the mockup's rules still hold.
    const cages = plan(MOCKUP, {}, 3)
    expect(movesOf(cages, 'right').length).toBeLessThanOrEqual(1)
    expect(cages.moves.every((m) => m.end > m.start)).toBe(true)
    // The left hand's first move, as drawn: free after E3's release, at A3's onset.
    expect(movesOf(cages, 'left')[0]).toEqual([3.5, 4])
    expect(positionsOf(cages, 'left')[0]).toEqual([48, 55, 0, 3.5])
    expect(cages.overlaps).toEqual([])
    expect(cages.positions.every((p) => p.hi - p.lo >= 5)).toBe(true)
  })

  it('holds one comfortable cage over a long passage within a fifth, not a 12-semitone box', () => {
    const melody = [60, 62, 64, 65, 67, 65, 64, 62]
    const notes = Array.from({ length: 32 }, (_, i) => R(melody[i % 8] as number, i, i + 1))
    expect(positionsOf(plan(notes), 'right')).toEqual([[60, 67, 0, 32]])
  })

  it('stretches briefly for an octave, then closes again', () => {
    const notes = [
      ...[60, 62, 64, 62].map((m, i) => R(m, i, i + 1)),
      R(60, 4, 5),
      R(72, 4, 5),
      ...[64, 62, 60, 62].map((m, i) => R(m, 5 + i, 6 + i)),
    ]
    const cages = plan(notes)
    const right = drawnSpans(cages, 'right')
    const wide = right.filter((p) => p.hi - p.lo >= 12)
    expect(wide).toHaveLength(1)
    expect(((wide[0]?.end ?? 0) - (wide[0]?.start ?? 0)) / BEAT).toBeLessThanOrEqual(1)
    expect(right.every((p) => p.hi - p.lo >= 5)).toBe(true)
  })

  it('reaches briefly rather than moving: two small moves never beat one reach', () => {
    // C4 for a beat, C5 for half a beat, back: the hand reaches up an octave and returns.
    const notes = [R(60, 0, 1), R(62, 1, 2), R(72, 2, 2.5), R(64, 3, 4), R(62, 4, 5)]
    const cages = plan(notes)
    expect(cages.moves).toEqual([])
    // The reach lasts its note, not more.
    const wide = drawnSpans(cages, 'right').filter((p) => p.hi - p.lo >= 10)
    expect(wide.map((p) => (p.end - p.start) / BEAT)).toEqual([0.5])
  })

  it('moves rather than holding a wide shape for bars, when free time allows', () => {
    // A bar around C4, a bar around C5, a bar around C4: each with a rest before the change.
    const bar = (root: number, from: number) =>
      [0, 2, 4, 2].map((d, i) => R(root + d, from + i, from + i + 0.5))
    const cages = plan([...bar(60, 0), ...bar(72, 4), ...bar(60, 8)])
    expect(cages.moves.length).toBe(2)
    expect(cages.positions.every((p) => p.hi - p.lo <= 7)).toBe(true)
  })

  it('covers two phrases that fit in the stretch together with one cage, not two', () => {
    // A bar around C4–E4, a bar around G4–B4: 11 semitones together, too wide for 7.
    const a = [60, 62, 64, 62].map((m, i) => R(m, i, i + 1))
    const b = [67, 69, 71, 69].map((m, i) => R(m, 4 + i, 5 + i))
    const cages = plan([...a, ...b])
    expect(cages.moves).toEqual([])
    expect(cages.outlines.filter((o) => o.hand === 'right')).toHaveLength(1)
  })

  it('moves to where the passage after the move needs no further move', () => {
    // A bar around C3, then two half bars that fit one octave together (C4–E4, then G4–B♭4):
    // one move, landing where it covers both, not one move per half bar.
    const before = [48, 50, 52, 50].map((m, i) => R(m, i, i + 1))
    const first = [60, 62, 64, 62].map((m, i) => R(m, 4 + i / 2, 4.5 + i / 2))
    const second = [67, 69, 70, 69].map((m, i) => R(m, 6 + i / 2, 6.5 + i / 2))
    const cages = plan([...before, ...first, ...second])
    expect(cages.moves).toHaveLength(1)
    const [move] = cages.moves
    expect(move?.to.lo).toBeLessThanOrEqual(60)
    const last = cages.outlines[cages.outlines.length - 1]
    expect(Math.max(...(last?.hi ?? []).map((p) => p.key))).toBeGreaterThanOrEqual(70)
  })

  it('glides with a long legato run instead of moving: sloped pieces, no ribbons', () => {
    const run = Array.from({ length: 24 }, (_, i) =>
      R(60 + Math.round(i * 1.75), i / 4, (i + 1) / 4),
    )
    const cages = plan(run)
    expect(cages.moves).toEqual([])
    expect(cages.positions.some((p) => p.toLo !== undefined)).toBe(true)
  })

  it('lets go of a held note it can’t reach with the new notes (the pedal holds it)', () => {
    // C2 held for two bars while the hand plays around C4: no stretched cage.
    const notes = [
      R(36, 0, 8),
      ...[60, 62, 64, 62, 60, 62, 64, 65].map((m, i) => R(m, 1 + i * 0.5, 1.5 + i * 0.5)),
    ]
    const cages = plan(notes)
    expect(cages.positions.filter((p) => p.stretched)).toEqual([])
    expect(Math.max(...cages.positions.map((p) => Math.max(p.hi, p.toHi ?? 0)))).toBeLessThan(72)
  })

  it('never counts a resting hand as an overlap', () => {
    // The right hand plays, then rests; the left hand's run climbs into its keys meanwhile.
    const notes = [
      R(67, 0, 1),
      R(69, 1, 2),
      ...[55, 57, 59, 60, 62, 64, 65, 67].map((m, i) => L(m, 2 + i * 0.25, 2.25 + i * 0.25)),
    ]
    expect(plan(notes).overlaps).toEqual([])
  })

  it('finds a note likely in the wrong hand: beyond the stretch, comfortable for the other', () => {
    const wrong = { ...R(50, 2, 3), id: 'wrong' }
    const notes = [
      R(72, 0, 4),
      R(76, 2, 3),
      wrong,
      L(48, 0, 1),
      L(52, 1, 2),
      L(48, 2, 3),
      L(52, 3, 4),
    ]
    expect(plan(notes).likelyWrongHand).toEqual(['wrong'])
  })

  it('makes one well-placed move for a run, not one per note', () => {
    const scale = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76]
    const notes = scale.map((m, i) => R(m, i / 2, (i + 1) / 2))
    expect(plan(notes).moves.length).toBeLessThanOrEqual(1)
  })

  it('never moves within the stretch at either end of the balance (review round 6)', () => {
    // A bar around C4, a bar around G♯4, again, each note followed by a rest: 12 together.
    const bar = (root: number, from: number) =>
      [0, 2, 4, 2].map((d, i) => R(root + d, from + i, from + i + 0.5))
    const notes = [...bar(60, 0), ...bar(68, 4), ...bar(60, 8), ...bar(68, 12)]
    expect(plan(notes, { balance: 0 }).moves).toEqual([])
    expect(plan(notes, { balance: 1 }).moves).toEqual([])
  })

  it('never draws a cage narrower than 5 semitones, under any settings', () => {
    const rand = mulberry32(5)
    for (let song = 0; song < 30; song++) {
      const notes = Array.from({ length: 40 }, () => {
        const from = Math.floor(rand() * 64) / 2
        return note(
          21 + Math.floor(rand() * 88),
          from,
          from + 0.5 + rand() * 2,
          rand() < 0.5 ? 0 : 1,
        )
      })
      const settings = {
        minWidth: rand() * 10 - 2,
        comfortSpan: rand() * 12,
        maxStretch: rand() * 20,
        balance: rand() * 1.4 - 0.2,
      }
      const cages = plan(notes, settings)
      expect(cages.positions.every((p) => p.hi - p.lo >= 5)).toBe(true)
      expect(cages.positions.every((p) => p.lo >= 21 && p.hi <= 108)).toBe(true)
    }
  })

  it('points spare room towards what comes next', () => {
    // Two notes a tone apart, then the line climbs: the 5-semitone cage leans up, so the next
    // passage needs no move.
    const notes = [R(60, 0, 1), R(62, 1, 2), R(64, 2, 3), R(65, 3, 4)]
    expect(positionsOf(plan(notes), 'right')).toEqual([[60, 65, 0, 4]])
  })

  it('draws a chord wider than the stretch at exactly its span, for that chord only', () => {
    const notes = [R(60, 0, 1), R(64, 1, 2), R(48, 2, 3), R(52, 2, 3), R(67, 2, 3), R(64, 3, 4)]
    const wide = drawnSpans(plan(notes), 'right').filter((p) => p.hi - p.lo > 12)
    expect(wide.map((p) => [p.lo, p.hi])).toEqual([[48, 67]])
  })

  describe('within the ceiling, no move (review round 6)', () => {
    /** The Einaudi figure: a pinky note, then thumb and finger, a bar of eighths. */
    const figure = (bar: number, pinky: number, held: boolean, top = 64) => [
      L(pinky, bar * 4, bar * 4 + (held ? 3 : 0.5)),
      ...[60, top, 60, top, 60].map((m, i) =>
        L(m, bar * 4 + 0.5 * (i + 1), bar * 4 + 0.5 * (i + 2)),
      ),
    ]
    const shape = (cages: ReturnType<typeof plan>) => ({
      moves: movesOf(cages, 'left'),
      outlines: cages.outlines.filter((o) => o.hand === 'left').length,
      windows: positionsOf(cages, 'left').map((p) => p.slice(0, 2)),
    })

    it('gives one outline, no move, with the pinky note held or short', () => {
      const short = plan([...figure(0, 52, false), ...figure(1, 52, false)])
      const held = plan([...figure(0, 52, true), ...figure(1, 52, true)])
      for (const cages of [short, held]) {
        expect(shape(cages).moves).toEqual([])
        expect(shape(cages).outlines).toBe(1)
      }
      // The position (tint) still differs: the held note sits in it, the short one is reached
      // (open question, report round 7).
      expect([shape(held).windows, shape(short).windows]).toEqual([[[52, 59]], [[58, 64]]])
    })

    it('joins two cages that fit within the stretch together: no move, no ribbon', () => {
      const notes = [
        ...[60, 62, 64, 62, 60, 62, 64, 62].map((m, i) => L(m, i, i + 1)),
        ...[67, 69, 72, 69, 67, 69, 72, 69].map((m, i) => L(m, 8 + i, 9 + i)),
      ]
      const cages = plan(notes)
      expect(movesOf(cages, 'left')).toEqual([])
      expect(cages.outlines.filter((o) => o.hand === 'left')).toHaveLength(1)
    })

    it('keeps the move where the two sides are wider than the stretch together', () => {
      const notes = [
        ...[60, 62, 64, 62, 60, 62, 64, 62].map((m, i) => L(m, i, i + 1)),
        ...[69, 71, 74, 71, 69, 71, 74, 71].map((m, i) => L(m, 8 + i, 9 + i)),
      ]
      expect(movesOf(plan(notes), 'left')).toHaveLength(1)
    })

    it('moves where the figure changes, not after a short pinky note (Melodia Africana III)', () => {
      // E3 + C4 E4 for two bars fits (12); then F3 + C4 F4 (12): E3 to F4 is 13.
      const notes = [
        ...figure(0, 52, false),
        ...figure(1, 52, false),
        ...figure(2, 53, false, 65),
        ...figure(3, 53, false, 65),
      ]
      const cages = plan(notes)
      // From the release of bar 2's last note (beat 7), before bar 3's F3.
      expect(movesOf(cages, 'left')).toEqual([[7, 7.5]])
    })

    it('keeps the bass note’s cut in a figure wider than the stretch (Canon’s ground)', () => {
      // B2 F#3 B3 D4, then A2 E3 A3 C#4: 15 each, so a cut in each figure stays.
      const notes = [47, 54, 59, 62, 45, 52, 57, 61].map((m, i) => L(m, i * 0.5, i * 0.5 + 0.5))
      expect(movesOf(plan(notes), 'left').length).toBeGreaterThanOrEqual(2)
    })
  })

  it('never leaves a gap: a rest of 3 bars is one backfilled cage in the rest tint', () => {
    // Review round 6: the cage isn't carried over the rest at the old position; the next one is
    // backfilled from the release (the ribbon's end), the waiting part in the rest tint.
    const notes = [R(60, 0, 1), R(64, 1, 2), R(76, 14, 15)]
    const cages = plan(notes)
    expect(positionsOf(cages, 'right').map((p) => p.slice(2))).toEqual([
      [0, 2],
      [2.5, 15],
    ])
    expect(movesOf(cages, 'right')).toEqual([[2, 2.5]])
    expect(cages.rests.map((r) => [r.start / BEAT, r.end / BEAT])).toEqual([[2.5, 14]])
    expect(gaps(notes, handOf, cages)).toEqual(NO_GAPS)
  })

  it('keeps one cage over a long rest in the same position, in the rest tint', () => {
    const notes = [R(60, 0, 1), R(64, 1, 2), R(62, 14, 15)]
    const cages = plan(notes)
    expect(positionsOf(cages, 'right').map((p) => p.slice(2))).toEqual([[0, 15]])
    expect(cages.rests.map((r) => [r.start / BEAT, r.end / BEAT])).toEqual([[2, 14]])
    expect(cages.moves).toEqual([])
  })

  it('ends a cage at its last note’s release: nothing after it', () => {
    const notes = [R(60, 0, 1), R(64, 1, 2), L(48, 0, 9)]
    const cages = plan(notes)
    expect(Math.max(...cages.outlines.filter((o) => o.hand === 'right').map((o) => o.end))).toBe(
      2 * BEAT,
    )
    expect(gaps(notes, handOf, cages)).toEqual(NO_GAPS)
  })

  it('backfills each hand’s first cage to the start of the song', () => {
    const cages = plan([R(60, 3, 4), R(64, 4, 5), L(48, 0, 2)])
    expect(positionsOf(cages, 'right')[0]?.[2]).toBe(0)
    expect(cages.rests.filter((r) => r.hand === 'right').map((r) => [r.start, r.end])).toEqual([
      [0, 3 * BEAT],
    ])
  })

  it('draws a move’s ribbon for the travel only: at most half a beat, from the release', () => {
    const notes = [R(60, 0, 1), R(76, 3, 4), R(60, 4.75, 5), R(76, 5, 6)]
    const cages = plan(notes)
    for (const m of cages.moves) {
      expect(m.end - m.start).toBeLessThanOrEqual(BEAT / 2)
      expect(m.end === m.start || m.end - m.start >= BEAT / 8).toBe(true)
    }
    expect(movesOf(cages, 'right')[0]).toEqual([1, 1.5])
    expect(gaps(notes, handOf, cages)).toEqual(NO_GAPS)
  })

  it('plans a loop region on its own: notes outside it change nothing inside', () => {
    const inside = [R(60, 4, 5), R(62, 5, 6), R(64, 6, 7), R(62, 7, 8)]
    const region = { startTick: 4 * BEAT, endTick: 8 * BEAT }
    const run = (outside: readonly Note[]) =>
      planRollingCages([...outside, ...inside], handOf, maps(), DEFAULT_ROLLING_SETTINGS, region)
    expect(run([R(84, 0, 4), R(86, 8, 12)])).toEqual(run([R(36, 0, 4), R(30, 8, 12)]))
    expect(positionsOf(run([]), 'right')).toEqual([[60, 65, 4, 8]])
  })

  it('ignores hidden notes', () => {
    const shown = [R(60, 0, 1), R(64, 1, 2)]
    expect(plan([...shown, note(100, 0, 2, 9)])).toEqual(plan(shown))
  })
  it('lets the pedal hold a note the hand can’t keep, from when it lets go', () => {
    // C3 held under C5 and D5: an octave and more away, so the hand lets go at C5's onset.
    const cages = plan([R(48, 0, 4), R(72, 1, 2), R(74, 2, 3)])
    expect(cages.pedalHolds).toEqual([
      { hand: 'right', id: '0:48:0', midi: 48, from: BEAT, end: 4 * BEAT },
    ])
  })

  it('keeps every note inside its hand’s simplified cage, with no gaps: random passages', () => {
    const random = mulberry32(115)
    for (let c = 0; c < 40; c++) {
      const notes: Note[] = []
      for (const channel of [0, 1]) {
        let at = 0
        let key = channel === 0 ? 67 : 48
        for (let i = 0; i < 40; i++) {
          at += [0, 0.25, 0.5, 1, 2][Math.floor(random() * 5)] as number
          key = Math.min(100, Math.max(28, key + Math.round((random() - 0.5) * 14)))
          const length = [0.25, 0.5, 1, 3][Math.floor(random() * 4)] as number
          notes.push(note(key, at, at + length, channel))
        }
      }
      const cages = plan(notes, {}, 64)
      expect(outside(notes, handOf, cages).map((n) => n.id)).toEqual([])
      expect(gaps(notes, handOf, cages)).toEqual(NO_GAPS)
      expect(narrow(cages)).toEqual({ fractional: 0, under: 0, slivers: 0 })
    }
  })

  // One test per file: 45 bundled songs since milestone 12 are too many for one test's limit.
  const files = [...folder('public/songs'), ...folder('test-fixtures/midi')]
  it('finds every bundled song and fixture', () => expect(files.length).toBeGreaterThan(5))

  it.each(files)(
    'keeps every note inside its hand’s simplified cage, with no seams or gaps: %s',
    (name, bytes) => {
      const song = parseMidi(bytes, { fileName: name })
      // Hands by channel parity: any split will do, the rule holds for every split.
      const byChannel = (n: Note): Hand => (n.channel % 2 === 0 ? 'right' : 'left')
      const barMap = BarMap.fromSong(song, null)
      const cages = planRollingCages(
        song.notes,
        byChannel,
        {
          tempoMap: new TempoMap(song.ppq, song.tempoEvents),
          barMap,
        },
        DEFAULT_ROLLING_SETTINGS,
      )
      expect({ name, outside: outside(song.notes, byChannel, cages).length }).toEqual({
        name,
        outside: 0,
      })
      // No seams (review round 5): outlines of a hand that touch have a move between them.
      const seams = cages.outlines.filter(
        (o) =>
          cages.outlines.some((p) => p.hand === o.hand && p.end === o.start) &&
          !cages.moves.some((m) => m.hand === o.hand && m.end === o.start),
      )
      expect({ name, seams: seams.length }).toEqual({ name, seams: 0 })
      expect({ name, gaps: gaps(song.notes, byChannel, cages) }).toEqual({ name, gaps: NO_GAPS })
      // The song's own beat (its PPQ and meter), not a 480-tick quarter: milestone 12 brought
      // 384-PPQ files and eighth-note beats.
      const beat = (tick: number) => barMap.ticksPerBeat(barMap.tickToPosition(tick).bar)
      expect({ name, ...narrow(cages, beat) }).toEqual({
        name,
        fractional: 0,
        under: 0,
        slivers: 0,
      })
    },
    // 30 s each, though the longest song takes about 2.5 s here: CI runners are slower.
    30_000,
  )
})
