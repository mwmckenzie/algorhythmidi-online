import { describe, expect, it } from 'vitest'

import type { CageQuad } from './cageQuads'
import { packCageQuads } from './packCageQuads'
import { placePackedCages } from './placePackedCages'

const quad = (startTick: number, x0 = 0): CageQuad => ({
  x0,
  x1: x0 + 1,
  x0End: x0,
  x1End: x0 + 1,
  inner: [0, 0, 0, 0],
  kind: 'cage',
  startTick,
  endTick: startTick + 10,
  openStart: false,
  openEnd: false,
  spanStart: startTick - 5,
  spanEnd: startTick + 15,
  carried: false,
  deck: -1,
})

describe('placePackedCages', () => {
  it('moves each kept instance’s ticks onto the timeline and sets its deck', () => {
    const song = packCageQuads([quad(0, 1), quad(100, 2)])
    const placed = placePackedCages([
      { cages: song, deck: 3, toTick: (t) => t + 1000, starts: () => true },
    ])
    expect(placed.count).toBe(2)
    expect([...placed.ticks.subarray(4, 8)]).toEqual([1100, 1110, 1095, 1115])
    const second = placed.data.subarray(23, 46)
    expect(second[0]).toBe(2)
    expect([second[2], second[3], second[18], second[19], second[21]]).toEqual([
      1100, 1110, 1095, 1115, 3,
    ])
  })

  it('keeps only what each placement starts, all in time order', () => {
    const a = packCageQuads([quad(0, 1), quad(500, 2)])
    const b = packCageQuads([quad(0, 3), quad(200, 4)])
    const placed = placePackedCages([
      { cages: a, deck: 0, toTick: (t) => t, starts: (t) => t < 400 },
      { cages: b, deck: 1, toTick: (t) => t + 100, starts: () => true },
    ])
    expect(placed.count).toBe(3)
    const xs = [0, 1, 2].map((i) => placed.data[i * 23])
    // a's 0, b's 0 at 100, b's 200 at 300.
    expect(xs).toEqual([1, 3, 4])
  })

  it('places nothing from nothing', () => {
    expect(placePackedCages([]).count).toBe(0)
  })
})
