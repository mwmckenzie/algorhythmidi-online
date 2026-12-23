// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { DEFAULT_ROLLING_SETTINGS } from './DEFAULT_ROLLING_SETTINGS'
import type { OnsetGroup } from './OnsetGroup'
import { reachWindow } from './reachWindow'
import { splitWideRuns } from './splitWideRuns'

/** One single-note group a beat, free before each. */
const groups = (keys: readonly number[]): OnsetGroup[] =>
  keys.map((midi, i) => {
    const note = { midi, startTick: i * 480, endTick: i * 480 + 240 }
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

describe('splitWideRuns', () => {
  it('leaves a stay that fits in the stretch as it is', () => {
    const g = groups([60, 64, 67, 71])
    const windows = g.map(() => ({ lo: 62, hi: 69 }))
    expect(splitWideRuns(g, windows, DEFAULT_ROLLING_SETTINGS)).toEqual(windows)
  })

  it('cuts a stay reaching down then up past the stretch, at the jump, into parts that fit', () => {
    const g = groups([60, 62, 64, 62, 72, 74, 76, 74])
    const out = splitWideRuns(
      g,
      g.map(() => ({ lo: 64, hi: 71 })),
      DEFAULT_ROLLING_SETTINGS,
    )
    const cover = (from: number, to: number) => {
      const reach = out.slice(from, to).map((w, i) => reachWindow(w, g[from + i] as OnsetGroup))
      return Math.max(...reach.map((r) => r.hi)) - Math.min(...reach.map((r) => r.lo))
    }
    expect(out.slice(0, 4).every((w) => w === out[0])).toBe(true)
    expect(out.slice(4).every((w) => w === out[4])).toBe(true)
    expect(out[4]).not.toEqual(out[0])
    expect([cover(0, 4), cover(4, 8)].every((w) => w <= 12)).toBe(true)
  })
})
