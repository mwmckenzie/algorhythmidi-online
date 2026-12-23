import { describe, expect, it } from 'vitest'

import { boxMeetsZone } from './boxMeetsZone'
import type { ProtectedZone } from './ProtectedZone'

/** A highway narrowing from 0–1000 at y 600 to 300–700 at y 200; the keyboard below it. */
const ZONE: ProtectedZone = {
  highway: [
    { x: 0, y: 600 },
    { x: 1000, y: 600 },
    { x: 700, y: 200 },
    { x: 300, y: 200 },
  ],
  keyboard: { left: 0, top: 600, right: 1000, bottom: 760 },
}

const box = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
})

describe('boxMeetsZone', () => {
  it('finds a box on the keyboard (a toast at the bottom)', () => {
    expect(boxMeetsZone(box(400, 700, 600, 750), ZONE)).toBe(true)
  })

  it('finds a box over the highway', () => {
    expect(boxMeetsZone(box(450, 300, 550, 400), ZONE)).toBe(true)
  })

  it('leaves the top band above the zone free', () => {
    expect(boxMeetsZone(box(400, 24, 600, 74), ZONE)).toBe(false)
  })

  it('leaves the gutter beside the trapezoid free, where a rectangle would not', () => {
    // Left of the highway's slanted edge (x = 300 at y 200, x = 150 at y 400).
    expect(boxMeetsZone(box(20, 220, 140, 380), ZONE)).toBe(false)
  })

  it('finds a box that only crosses the slanted edge', () => {
    expect(boxMeetsZone(box(200, 300, 260, 340), ZONE)).toBe(true)
  })

  it('lets a box sit right on the border', () => {
    expect(boxMeetsZone(box(400, 150, 600, 200), ZONE)).toBe(false)
  })

  it('ignores empty boxes', () => {
    expect(boxMeetsZone(box(500, 400, 500, 400), ZONE)).toBe(false)
  })
})
