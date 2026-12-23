import { describe, expect, it } from 'vitest'

import { KEYBOARD } from './KEYBOARD'
import { measureZone } from './measureZone'

/** A simple perspective along -z: farther points shrink towards (500, 100). */
const project = (x: number, y: number, z: number) => {
  const depth = 1 - z / 10
  return { x: 500 + ((x - KEYBOARD.width / 2) * 18) / depth, y: 100 + (500 - y * 40) / depth }
}

describe('measureZone', () => {
  const zone = measureZone({
    project,
    nowZ: -KEYBOARD.whiteLength,
    aheadLength: 20,
    keyTop: 0.5,
    keyBottom: -0.4,
  })

  it('is a trapezoid narrowing up the highway', () => {
    const [nearLeft, nearRight, farRight, farLeft] = zone.highway
    expect(nearRight.x - nearLeft.x).toBeGreaterThan(farRight.x - farLeft.x)
    expect(farLeft.y).toBeLessThan(nearLeft.y)
    expect(farLeft.y).toBeCloseTo(farRight.y)
  })

  it('puts the keyboard box from the hit line down to the front edge', () => {
    expect(zone.keyboard.top).toBeLessThanOrEqual(zone.highway[0].y)
    expect(zone.keyboard.bottom).toBeGreaterThan(zone.highway[0].y)
    expect(zone.keyboard.left).toBeLessThan(zone.highway[0].x)
  })

  it('reaches farther with a longer look', () => {
    const longer = measureZone({
      project,
      nowZ: -KEYBOARD.whiteLength,
      aheadLength: 40,
      keyTop: 0.5,
      keyBottom: -0.4,
    })
    expect(longer.highway[3].y).toBeLessThan(zone.highway[3].y)
  })
})
