import { describe, expect, it } from 'vitest'

import { budgetMs } from './budgetMs'
import { drawnLevel } from './drawnLevel'
import { probeStart } from './probeStart'
import { probeVerdict } from './probeVerdict'
import { readProbeRecord } from './readProbeRecord'

describe("Auto's probe", () => {
  it('starts from the renderer string: software none, weak from Lite, the rest from High', () => {
    expect(probeStart('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))')).toMatchObject(
      {
        levels: [],
        level: 'minimal',
      },
    )
    expect(probeStart('ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11)')).toMatchObject({
      levels: ['lite', 'minimal'],
      level: 'lite',
    })
    expect(probeStart('ANGLE (Qualcomm, Adreno (TM) 540, OpenGL ES 3.2)').levels).toEqual([
      'lite',
      'minimal',
    ])
    expect(probeStart('ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 Direct3D11)').levels).toEqual([
      'high',
      'balanced',
      'lite',
      'minimal',
    ])
    // Unknown is probed from High, and Ultra never.
    expect(probeStart(null).levels[0]).toBe('high')
  })

  it('picks the first level within its whole budget, else the last tried', () => {
    const m = (level: 'high' | 'balanced' | 'lite', p90: number, budget = 16.7) => ({
      level,
      p90,
      budgetMs: budget,
      frames: 60,
    })
    expect(probeVerdict([m('high', 20), m('balanced', 16.7), m('lite', 9, 33.3)])).toBe('balanced')
    expect(probeVerdict([m('high', 30), m('balanced', 25), m('lite', 40, 33.3)])).toBe('lite')
    expect(probeVerdict([])).toBe('minimal')
  })

  it('budgets 16.7 ms at the display rate and 33.3 ms at 30, the Frame rate setting first', () => {
    expect(budgetMs('high', 'auto')).toBeCloseTo(16.67, 1)
    expect(budgetMs('lite', 'auto')).toBeCloseTo(33.33, 1)
    expect(budgetMs('lite', '60')).toBeCloseTo(16.67, 1)
    expect(budgetMs('high', '30')).toBeCloseTo(33.33, 1)
  })

  it('Auto draws at its level, High until the probe has said', () => {
    expect(drawnLevel('lite')).toBe('lite')
    expect(drawnLevel('auto')).toBe('high')
    expect(drawnLevel('auto', 'balanced')).toBe('balanced')
  })

  it('reads a stored record only for the GPU it was measured on', () => {
    const record = {
      version: 1,
      gpu: 'RTX',
      level: 'balanced',
      at: '2026-12-10T00:00:00Z',
      rule: 'GeForce GTX / RTX',
      measured: [],
    }
    expect(readProbeRecord(record, 'RTX')).toEqual(record)
    expect(readProbeRecord(record, 'Iris Xe')).toBeNull()
    expect(readProbeRecord({ ...record, level: 'turbo' }, 'RTX')).toBeNull()
    expect(readProbeRecord('nonsense', 'RTX')).toBeNull()
  })
})
