// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { onsetGroups } from './onsetGroups'

// 480 ticks a beat at 120 bpm: 1 tick ≈ 1.04 ms.
const seconds = (tick: number) => tick / 960
const beats = (from: number, to: number) => (to - from) / 480
const n = (midi: number, startTick: number, endTick: number) => ({ midi, startTick, endTick })

describe('onsetGroups', () => {
  it('groups onsets within 30 ms, with what is held, how long, and the free time before', () => {
    const groups = onsetGroups(
      [n(60, 0, 960), n(64, 20, 480), n(67, 480, 720), n(72, 1440, 1920)],
      seconds,
      beats,
    )
    expect(groups.map((g) => [g.tick, g.low, g.high, g.onsets.length, g.held.length])).toEqual([
      [0, 60, 64, 2, 0],
      [480, 60, 67, 1, 1],
      [1440, 72, 72, 1, 0],
    ])
    // Held: to the next group; the last one until its note ends.
    expect(groups.map((g) => g.holdBeats)).toEqual([1, 1, 1])
    // A note held across the onset: no free time; the first group: all the time in the world.
    expect(groups.map((g) => g.freeBeats)).toEqual([Infinity, 0, 1])
  })

  it('counts a rest as free time, not as time the shape is held', () => {
    const [first] = onsetGroups([n(60, 0, 240), n(62, 1920, 2400)], seconds, beats)
    expect(first?.holdBeats).toBe(0.5)
  })
})
