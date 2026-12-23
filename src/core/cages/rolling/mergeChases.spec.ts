// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { DEFAULT_ROLLING_SETTINGS } from './DEFAULT_ROLLING_SETTINGS'
import { mergeChases } from './mergeChases'
import type { OnsetGroup } from './OnsetGroup'

const BEAT = 480
/** One single-note group a beat, half a beat free before each. */
const groups = (keys: readonly number[]): OnsetGroup[] =>
  keys.map((midi, i) => {
    const note = { midi, startTick: i * BEAT, endTick: i * BEAT + BEAT / 2 }
    return {
      tick: note.startTick,
      low: midi,
      high: midi,
      onsets: [note],
      held: [],
      released: [],
      holdBeats: 1,
      freeBeats: i === 0 ? Infinity : 0.5,
      sinceBeats: i === 0 ? Infinity : 1,
    }
  })
const A = { lo: 44, hi: 51 }
const B = { lo: 58, hi: 65 }
const C = { lo: 62, hi: 69 }
// A bar around A2, then two beats around B♭3, then E4–G4: only B and C fit an octave together.
const keys = [45, 47, 48, 47, 58, 60, 64, 67, 65, 64]
const windows = [A, A, A, A, B, B, C, C, C, C]

describe('mergeChases', () => {
  it('holds two stays a chasing move splits in one cage when they fit the stretch together', () => {
    const out = mergeChases(
      groups(keys),
      windows,
      new Set(),
      DEFAULT_ROLLING_SETTINGS,
      () => 4 * BEAT,
    )
    expect(out.slice(0, 4)).toEqual([A, A, A, A])
    expect(new Set(out.slice(4))).toHaveLength(1)
    // Its cage, stretched to every note it plays, within an octave.
    const w = out[4] ?? { lo: NaN, hi: NaN }
    expect(Math.max(w.hi, 67) - Math.min(w.lo, 58)).toBeLessThanOrEqual(12)
  })

  it('leaves stride jumps, and moves more than a bar apart', () => {
    const g = groups(keys)
    expect(mergeChases(g, windows, new Set([6]), DEFAULT_ROLLING_SETTINGS, () => 4 * BEAT)).toEqual(
      windows,
    )
    expect(mergeChases(g, windows, new Set(), DEFAULT_ROLLING_SETTINGS, () => BEAT)).toEqual(
      windows,
    )
  })
})
