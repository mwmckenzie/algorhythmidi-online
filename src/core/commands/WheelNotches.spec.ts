// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { WheelEventLike } from './WheelEventLike'
import { wheelInput, WheelNotches } from './WheelNotches'

/** As Chrome sends it: 100 px and a wheelDelta of 120 per notch, opposite signs. */
const wheel = (x: number, y: number, more: Partial<WheelEventLike> = {}): WheelEventLike => ({
  deltaX: x * 100,
  deltaY: y * 100,
  deltaMode: 0,
  wheelDeltaX: x * -120,
  wheelDeltaY: y * -120,
  ...more,
})

/** The steps a run of events makes, `gap` ms apart. */
function steps(events: readonly WheelEventLike[], gap = 10): number[] {
  const notches = new WheelNotches()
  return events.map((e, i) => notches.push(e, i * gap))
}

describe('wheelInput', () => {
  it('names the direction by the larger axis', () => {
    expect(wheelInput(wheel(0, -1))).toBe('wheelUp')
    expect(wheelInput(wheel(0, 1))).toBe('wheelDown')
    expect(wheelInput(wheel(-1, 0))).toBe('wheelLeft')
    expect(wheelInput(wheel(1, 0.2))).toBe('wheelRight')
    expect(wheelInput(wheel(0, 0))).toBeNull()
  })

  it('with Shift, is the wheel whichever axis the browser reports', () => {
    const shiftKey = true
    expect(wheelInput(wheel(0, -1, { shiftKey }))).toBe('wheelUp')
    expect(wheelInput(wheel(-1, 0, { shiftKey }))).toBe('wheelUp')
    expect(wheelInput(wheel(1, 0, { shiftKey }))).toBe('wheelDown')
    expect(steps([wheel(1, 0, { shiftKey }), wheel(2, 0, { shiftKey })])).toEqual([1, 2])
  })
})

describe('WheelNotches: one notch is one step', () => {
  it('in one event, also when the browser scales it or joins two notches', () => {
    expect(steps([wheel(0, 1), wheel(0, 1)])).toEqual([1, 1])
    expect(steps([wheel(0, 1.25), wheel(0, 1.25), wheel(0, 1.25)])).toEqual([1, 1, 1])
    expect(steps([wheel(0, 2.5), wheel(0, 2.5), wheel(0, 5)])).toEqual([1, 1, 2])
    expect(steps([wheel(0, 1), wheel(0, 2)])).toEqual([1, 2])
    expect(steps([wheel(-1, 0)])).toEqual([1])
  })

  it('when the first event already joins two', () => {
    expect(steps([wheel(0, 2), wheel(0, 1), wheel(0, 3)])).toEqual([2, 1, 3])
  })

  it('as a TourBox sends a fast turn (Chrome, Windows, its own log)', () => {
    // [ms since the one before, deltaY]
    const log = [
      [2468, -100],
      [7, -100],
      [8, -200],
      [9, -100],
      [9, -100],
      [24, -100],
      [73, 100],
      [27, 100],
      [8, 100],
      [2, 200],
      [10, 100],
      [10, 200],
      [11, 100],
    ] as const
    const notches = new WheelNotches()
    let at = 0
    const made = log.map(([gap, deltaY]) => notches.push(wheel(0, deltaY / 100), (at += gap)))
    expect(made).toEqual([1, 1, 2, 1, 1, 1, 1, 1, 1, 2, 1, 2, 1])
  })

  it('in many small events', () => {
    expect(steps(Array.from({ length: 8 }, () => wheel(0, 0.25)))).toEqual([0, 0, 0, 1, 0, 0, 0, 1])
    const tenths = steps(Array.from({ length: 30 }, () => wheel(0, 0.1)))
    expect(tenths.reduce((a, b) => a + b)).toBe(3)
  })

  it('starts over when the turn changes direction or pauses', () => {
    expect(steps([wheel(0, 0.75), wheel(0, -0.5), wheel(0, -0.5)])).toEqual([0, 0, 1])
    expect(steps([wheel(0, 0.75), wheel(0, 0.5)], 1500)).toEqual([0, 0])
  })

  it('without wheelDelta, by pixels, lines or pages', () => {
    const bare = (deltaY: number, deltaMode: number) => ({ deltaX: 0, deltaY, deltaMode })
    expect(steps([bare(100, 0), bare(3, 1), bare(1, 2), bare(1, 1)])).toEqual([1, 1, 1, 0])
  })
})
