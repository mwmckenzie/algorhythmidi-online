// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { firstPassPreset, keepSamples, presetSamples } from './firstPassPreset'
import { selfHostedPianoPreset } from './selfHostedPianoPreset'

const full = selfHostedPianoPreset('/samples')

/** The groups matching `key` at `velocity`, as smplr matches them. */
const matches = (preset: ReturnType<typeof firstPassPreset>, key: number, velocity: number) =>
  preset.groups
    .filter(
      (g) => (g.velRange ?? [0, 127])[0] <= velocity && velocity <= (g.velRange ?? [0, 127])[1],
    )
    .flatMap((g) =>
      g.regions.filter(
        (r) =>
          (r.keyRange as [number, number])[0] <= key && key <= (r.keyRange as [number, number])[1],
      ),
    )

describe('firstPassPreset (milestone 14)', () => {
  const first = firstPassPreset(full)

  it('29 files, all from the full piano, every key at every velocity once', () => {
    const names = presetSamples(first)
    expect(names).toHaveLength(29)
    const all = new Set(presetSamples(full))
    expect(names.every((n) => all.has(n))).toBe(true)
    for (let key = 21; key <= 108; key++) {
      for (const velocity of [1, 40, 41, 67, 84, 85, 100, 127]) {
        expect(matches(first, key, velocity)).toHaveLength(1)
      }
    }
  })

  it('Mf-group samples only, none more than 2 semitones from a key it plays', () => {
    const mfGroup = full.groups.find((g) => g.velRange?.[0] === 85)
    const mf = new Set(mfGroup?.regions.map((r) => r.sample))
    expect(presetSamples(first).every((n) => mf.has(n))).toBe(true)
    for (let key = 21; key <= 108; key++) {
      const [region] = matches(first, key, 90)
      expect(Math.abs((region?.pitch ?? 0) - key)).toBeLessThanOrEqual(2)
    }
  })

  it("the soft notes' low-pass: velocities up to 40 at 1 kHz, the rest open", () => {
    expect(first.groups.map((g) => [g.velRange, g.lpfCutoffHz])).toEqual([
      [[1, 40], 1000],
      [[41, 127], undefined],
    ])
  })

  it('keepSamples: a missing file’s keys go to its neighbours', () => {
    const names = presetSamples(first)
    const gone = names[10] as string
    const kept = keepSamples(first, new Set(names.filter((n) => n !== gone)))
    expect(presetSamples(kept)).toHaveLength(names.length - 1)
    for (let key = 21; key <= 108; key++) expect(matches(kept, key, 90)).toHaveLength(1)
  })
})
