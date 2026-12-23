// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { frameDue } from './frameDue'

/** Frames drawn in `ms` of display frames `every` ms apart (± `jitter`), under a cap. */
function drawn(every: number, capMs: number | null, ms = 3000, jitter = 0): number {
  let last: number | null = null
  let count = 0
  for (let i = 0, now = 0; now < ms; i++, now = i * every + (i % 2 === 0 ? jitter : -jitter)) {
    if (!frameDue(now, last, capMs)) continue
    last = now
    count++
  }
  return count
}

describe('frameDue', () => {
  it('without a cap, draws every frame', () => {
    expect(drawn(1000 / 60, null)).toBe(180)
  })

  it('at 30 fps, draws every other frame of a 60 Hz display, jitter or not', () => {
    expect(drawn(1000 / 60, 1000 / 30)).toBe(90)
    expect(drawn(1000 / 60, 1000 / 30, 3000, 1.5)).toBe(90)
  })

  it('at 30 fps on 120 and 144 Hz displays, never more than 30 a second', () => {
    expect(drawn(1000 / 120, 1000 / 30)).toBe(90)
    const at144 = drawn(1000 / 144, 1000 / 30)
    expect(at144).toBeLessThanOrEqual(90)
    expect(at144).toBeGreaterThanOrEqual(84)
  })

  it('at 60 fps on a 60 Hz display draws every frame; on 120 Hz every other', () => {
    expect(drawn(1000 / 60, 1000 / 60, 3000, 1)).toBe(180)
    expect(drawn(1000 / 120, 1000 / 60)).toBe(180)
  })

  it('the first frame after a rest is always due', () => {
    expect(frameDue(5, null, 1000 / 30)).toBe(true)
  })
})
