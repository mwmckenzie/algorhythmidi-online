// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { DEFAULT_ROLLING_SETTINGS } from './DEFAULT_ROLLING_SETTINGS'
import { onsetGroups } from './onsetGroups'
import type { PlannerNote } from './PlannerNote'
import { strideJumps } from './strideJumps'

const n = (midi: number, from: number, to: number): PlannerNote => ({
  midi,
  startTick: from * 480,
  endTick: to * 480,
})
const groupsOf = (notes: PlannerNote[]) =>
  onsetGroups(
    notes,
    (t) => t / 960,
    (a, b) => (b - a) / 480,
    12,
  )
const middle = (count: number) => Array.from({ length: count }, () => ({ lo: 45, hi: 52 }))

describe('strideJumps', () => {
  it('gives each bass and chord of a stride run a position of its own', () => {
    const notes: PlannerNote[] = []
    for (let beat = 0; beat < 4; beat++) {
      notes.push(n(36, beat, beat + 0.4), n(48, beat, beat + 0.4))
      notes.push(n(55, beat + 0.5, beat + 0.9), n(60, beat + 0.5, beat + 0.9))
    }
    const groups = groupsOf(notes)
    const out = strideJumps(groups, middle(groups.length), DEFAULT_ROLLING_SETTINGS)
    expect(out[0]).toEqual({ lo: 36, hi: 48 })
    expect(out[1]).toEqual({ lo: 55, hi: 60 })
    expect(new Set(out.map((w) => w.lo)).size).toBe(2)
  })

  it('leaves a line of single notes (a ground bass) to reach', () => {
    const notes = [45, 52, 57, 61, 47, 54, 59, 62].map((m, i) => n(m, i / 2, i / 2 + 0.5))
    const groups = groupsOf(notes)
    const windows = middle(groups.length)
    expect(strideJumps(groups, windows, DEFAULT_ROLLING_SETTINGS)).toEqual(windows)
  })

  it('doesn’t jump while a note is held into the next group', () => {
    const notes: PlannerNote[] = []
    for (let beat = 0; beat < 4; beat++) {
      notes.push(n(43, beat, beat + 0.9), n(48, beat, beat + 0.9))
      notes.push(n(55, beat + 0.5, beat + 0.9), n(60, beat + 0.5, beat + 0.9))
    }
    const groups = groupsOf(notes)
    const windows = middle(groups.length)
    expect(strideJumps(groups, windows, DEFAULT_ROLLING_SETTINGS)).toEqual(windows)
  })
})
