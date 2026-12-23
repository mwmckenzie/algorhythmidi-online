import { describe, expect, it } from 'vitest'

import { createRandom } from './createRandom'
import { GENERATOR_FIELDS } from './GENERATOR_FIELDS'
import { GENERATOR_GROUPS } from './GENERATOR_GROUPS'
import { MeterPlan } from './MeterPlan'
import { pickWeighted } from './pickWeighted'
import { DEFAULT_GENERATOR_SETTINGS, readGeneratorSettings } from './readGeneratorSettings'
import { shapeVelocities } from './shapeVelocities'
import { smoothTempo } from './smoothTempo'
import { untangleNotes } from './untangleNotes'

const m = (numerator: number, denominator = 4) => ({ numerator, denominator })

describe('the settings', () => {
  it('shows every setting in exactly one group', () => {
    const shown = GENERATOR_GROUPS.flatMap((g) => g.keys)
    expect([...shown].sort()).toEqual(Object.keys(GENERATOR_FIELDS).sort())
  })

  it('has defaults that survive being read back', () => {
    for (const [key, field] of Object.entries(GENERATOR_FIELDS))
      expect(DEFAULT_GENERATOR_SETTINGS[key as keyof typeof GENERATOR_FIELDS]).toBe(field.default)
  })

  it('keeps stored values within limits and drops nonsense', () => {
    const read = readGeneratorSettings({
      order: 99,
      weightPower: 1.23,
      start: 'nowhere',
      endOnBar: 'yes',
      syncBars: NaN,
      extra: 1,
    })
    expect(read).toMatchObject({ order: 8, weightPower: 1.2, start: 'random', endOnBar: true })
    expect(read.syncBars).toBe(2)
    expect('extra' in read).toBe(false)
  })
})

describe('pickWeighted', () => {
  it('follows the weights, and never picks a 0 beside others', () => {
    const random = createRandom(1)
    const counts = [0, 0, 0]
    for (let i = 0; i < 4000; i++) counts[pickWeighted([1, 0, 3], random)]!++
    expect(counts[1]).toBe(0)
    expect(counts[2]! / counts[0]!).toBeGreaterThan(2.5)
    expect(counts[2]! / counts[0]!).toBeLessThan(3.5)
  })
})

describe('MeterPlan', () => {
  const plan = (source: ReturnType<typeof m>[], change = {}, seed = 1) =>
    new MeterPlan(source, 480, { ...DEFAULT_GENERATOR_SETTINGS, ...change }, createRandom(seed))

  it('only makes meter changes the source makes', () => {
    // 3/4 always comes in pairs, 4/4 in pairs.
    const source = Array.from({ length: 40 }, (_, i) => (i % 4 < 2 ? m(4) : m(3)))
    const meters = plan(source, { start: 'opening' })
    const beats = Array.from(
      { length: 60 },
      (_, bar) => meters.barAt(meters.barStart(bar)).meter.numerator,
    )
    // One bar in, it can't know yet whether that was the first of the pair or the second.
    expect(beats.join('')).toMatch(/^4{1,2}(3344)+3{0,2}4?$/)
  })

  it('finds bars, line-up points and changes', () => {
    const meters = plan([m(4), m(3)], { meterMode: 'source' })
    expect(meters.barAt(1920)).toMatchObject({ bar: 1, start: 1920, end: 3360 })
    expect(meters.nextSync(100, 2)).toBe(3360)
    expect(meters.changes(3400).map((c) => c.tick)).toEqual([0, 1920, 3360])
  })
})

describe('the finishing layers', () => {
  it('keeps a steady tempo steady and softens a jump', () => {
    for (const v of smoothTempo([500, 500, 500], 4)) expect(v).toBeCloseTo(500)
    const [before, after] = smoothTempo([400, 600], 1) as [number, number]
    expect(before).toBeGreaterThan(400)
    expect(after).toBeLessThan(600)
  })

  it('averages loudness and holds it between the limits', () => {
    const shaped = shapeVelocities(
      [10, 100, 100],
      { ...DEFAULT_GENERATOR_SETTINGS, velocityWindow: 2, diceCount: 0, velocityCeiling: 90 },
      createRandom(1),
    )
    expect(shaped).toEqual([25, 55, 90])
  })

  it('ends a note where its key is struck again', () => {
    const n = (start: number, end: number, midi = 60) => ({
      channel: 0,
      midi,
      start,
      end,
      velocity: 80,
    })
    expect(untangleNotes([n(0, 50), n(20, 40), n(0, 10), n(0, 50, 61)])).toEqual([
      n(0, 20),
      n(0, 50, 61),
      n(20, 40),
    ])
  })
})
