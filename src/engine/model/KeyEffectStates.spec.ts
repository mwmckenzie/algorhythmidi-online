// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { KeyEffectStates } from './KeyEffectStates'
import { KeyStates } from './KeyStates'

/** C4 is key 39 of 88, D4 key 41. */
const C4 = 39
const D4 = 41
const song = new KeyStates([{ midi: 60, startTick: 0, endTick: 480, velocity: 70 }]).at(10, 0, 0)

const sounding = (effects: KeyEffectStates) =>
  effects.from(song).flatMap((s) => (s.sounding ? [[s.midi, s.velocity]] : []))

describe('KeyEffectStates', () => {
  it('follows the song by default, whatever the player does', () => {
    const effects = new KeyEffectStates()
    effects.press(D4, 90)
    expect(effects.from(song)).toBe(song)
    expect(effects.takePresses()).toEqual([])
    expect(effects.held.size).toBe(0)
  })

  it("takes the player's keys alone, or either's", () => {
    const effects = new KeyEffectStates()
    effects.source = 'mine'
    expect(sounding(effects)).toEqual([])
    effects.press(D4, 90)
    expect(sounding(effects)).toEqual([[62, 90]])
    expect(effects.song).toBe(false)
    effects.source = 'both'
    expect(sounding(effects)).toEqual([
      [60, 70],
      [62, 90],
    ])
    effects.press(C4, 100)
    expect(sounding(effects)[0]).toEqual([60, 100])
    effects.release(C4)
    effects.release(D4)
    expect(sounding(effects)).toEqual([[60, 70]])
  })

  it('hands each press over once', () => {
    const effects = new KeyEffectStates()
    effects.source = 'mine'
    effects.press(D4, 90)
    expect(effects.takePresses()).toEqual([{ midi: 62, velocity: 90 }])
    expect(effects.takePresses()).toEqual([])
    expect([...effects.held]).toEqual([D4])
    effects.press(200, 90)
    expect(effects.takePresses()).toEqual([])
  })
})
