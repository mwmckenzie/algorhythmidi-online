import { describe, expect, it } from 'vitest'

import { SETTINGS_REGISTRY } from './SETTINGS_REGISTRY'
import type { NumberSetting } from './SettingDefinition'

const numbers = Object.entries(SETTINGS_REGISTRY).filter(
  (e): e is [string, NumberSetting] => e[1].kind === 'number',
)
const def = (key: keyof typeof SETTINGS_REGISTRY) => SETTINGS_REGISTRY[key] as NumberSetting
const SHOWN: Record<string, number> = { mm: 23.5, percent: 100 }
const shown = (d: NumberSetting, v: number) => v * (SHOWN[d.unit] ?? 1)
const onGrid = (steps: number) => Math.abs(steps - Math.round(steps)) < 1e-6
/** The keys whose definition fails `test`, so a failure names them. */
const failing = (test: (d: NumberSetting, key: string) => boolean) =>
  numbers.filter(([key, d]) => !test(d, key)).map(([key]) => key)
const WHOLE = [
  'practice.tempoStep',
  'practice.preRollBeats',
  'render.particleBudget',
  'names.textSize',
  'names.height',
  'names.keySize',
] as const

describe('withFineSteps (milestone 11 Phase 1d)', () => {
  it('makes steps at least 5× finer, clean (1-2-5) in the stored unit', () => {
    const clean = (step: number) => {
      const mantissa = step / 10 ** Math.floor(Math.log10(step) + 1e-9)
      return [1, 2, 5].some((m) => Math.abs(mantissa - m) < 1e-6)
    }
    const finer = (d: NumberSetting) =>
      d.step * 5 <= (d.coarseStep as number) * (1 + 1e-9) && clean(d.step)
    expect(failing((d) => d.whole === true || finer(d))).toEqual([])
  })

  it('gives the steps listed in the plan', () => {
    expect(def('camera.tiltDeg').step).toBe(0.2)
    expect(def('opacity.lane').step).toBe(0.01)
    expect(def('audio.master').step).toBe(0.002)
    expect(def('audio.crossfade').step).toBe(0.1)
    expect(def('effects.pulseDecayMs').step).toBe(2)
    // 0.05 and 0.01 world units: 1.175 → 0.235 mm and 0.235 → 0.047 mm.
    expect(def('keyboard.thickness').step).toBe(0.01)
    expect(def('keyboard.gap').step).toBe(0.002)
  })

  it('keeps the old step for Shift+arrow, and whole-only settings as they were', () => {
    expect(def('camera.tiltDeg').coarseStep).toBe(1)
    expect(WHOLE.map((key) => [key, def(key).whole, def(key).coarseStep])).toEqual(
      WHOLE.map((key) => [key, true, undefined]),
    )
    expect(def('render.particleBudget').step).toBe(256)
  })

  it('shows enough decimals to tell every step apart', () => {
    expect(failing((d) => 10 ** -d.digits <= shown(d, d.step) * (1 + 1e-9))).toEqual([])
  })

  it('keeps every default, and every old stop, on the new grid', () => {
    // A grand's 12 mm black keys (12/23.5) were off the old grid too; "default" allows half a step.
    const defaultOnGrid = (d: NumberSetting, key: string) =>
      key === 'keyboard.blackHeight' || onGrid((d.default - d.min) / d.step)
    expect(failing(defaultOnGrid)).toEqual([])
    expect(failing((d) => onGrid((d.coarseStep ?? d.step) / d.step))).toEqual([])
  })

  it('leaves every minimum as it was (only the tempo slider got a new one)', () => {
    expect(def('audio.crossfade').min).toBe(0)
    expect(def('practice.preRollBeats').min).toBe(0)
    expect(def('appearance.hideControlsAfter').min).toBe(0.5)
  })
})
