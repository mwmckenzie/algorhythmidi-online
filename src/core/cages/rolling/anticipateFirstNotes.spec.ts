// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { anticipateFirstNotes } from './anticipateFirstNotes'
import type { CageOutline } from './CageOutline'
import { carveOutlines } from './carveOutlines'
import { edgeAt } from './edgeAt'
import { outlineOverlaps } from './outlineOverlaps'

const BEAT = 480
const at = (beats: number) => beats * BEAT
const n = (midi: number, from: number, to: number) => ({
  midi,
  startTick: at(from),
  endTick: at(to),
})
const edge = (...points: [number, number][]) =>
  points.map(([beats, key]) => ({ tick: at(beats), key }))

// Nocturne 62/1's start, simplified: the right hand's first notes are a chord rolled from the
// bass (37 at beat 4, then 44); its backfilled cage keeps the planner's first position (44–49)
// and only ramps down to 37 just before the note. The left hand waits at 42–49 until beat 8.
const right: CageOutline = {
  hand: 'right',
  start: 0,
  end: at(6),
  lo: edge([0, 44], [3, 44], [4, 37], [6, 37]),
  hi: edge([0, 49], [6, 49]),
}
const left: CageOutline = {
  hand: 'left',
  start: 0,
  end: at(10),
  lo: edge([0, 42], [10, 42]),
  hi: edge([0, 49], [10, 49]),
}
const notes = { right: [n(37, 4, 6), n(44, 4.25, 6)], left: [n(42, 8, 10)] }
const carved = (outlines: CageOutline[]) => {
  const out = carveOutlines(
    outlines,
    notes,
    () => Infinity,
    () => BEAT,
  )
  return {
    out,
    other: outlineOverlaps(
      out,
      notes,
      () => Infinity,
      () => BEAT,
    ).keyBeats.other,
  }
}

describe('anticipateFirstNotes', () => {
  it('holds the cage a hand has at its first note back to the start', () => {
    const [out] = anticipateFirstNotes([right], notes.right)
    expect(out?.lo).toEqual(edge([0, 37], [4, 37], [6, 37]))
    expect(out?.hi).toEqual(edge([0, 49], [4, 49], [6, 49]))
  })

  it('lets the carve split the hands at the gap between their first notes (review round 9)', () => {
    // Without it, the right hand's backfill stays on the left hand's keys before any note.
    expect(carved([right, left]).other).toBeGreaterThan(0)
    const { out, other } = carved([
      ...anticipateFirstNotes([right], notes.right),
      ...anticipateFirstNotes([left], notes.left),
    ])
    expect(other).toBe(0)
    const r = out.find((o) => o.hand === 'right') as CageOutline
    // 37 and 42: the right hand keeps 37 up to below the left hand's 42.
    expect([edgeAt(r.lo, at(1)), edgeAt(r.hi, at(1))]).toEqual([37, 41])
  })

  it('rounds outwards where the first note is part-way along a slope', () => {
    const sloped: CageOutline = { ...right, lo: edge([0, 44], [4, 40], [6, 36]) }
    const [out] = anticipateFirstNotes([sloped], [n(41, 2, 6)])
    // 42 at beat 2: whole already; the next point carries on as before.
    expect(out?.lo).toEqual(edge([0, 42], [2, 42], [4, 40], [6, 36]))
    const [part] = anticipateFirstNotes([sloped], [n(41, 2.5, 6)])
    // 41.5 at beat 2.5: held at 41, a whole key below.
    expect(part?.lo.slice(0, 2)).toEqual(edge([0, 41], [2.5, 41]))
  })

  it('changes nothing for a hand whose outline starts at its first note', () => {
    expect(anticipateFirstNotes([left], [n(42, 0, 2)])).toEqual([left])
  })
})
