// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { Look } from '../looks/Look'
import { DEFAULT_SETTINGS } from '../settings/DEFAULT_SETTINGS'
import { withSetting } from '../settings/settingValues'
import { migrateLooksToStages } from './migrateLooksToStages'

const NOW = '2026-12-10T10:00:00.000Z'
const look = (id: string, createdAt: string, values: Look['values']): Look => ({
  id,
  name: id,
  builtIn: false,
  createdAt,
  updatedAt: createdAt,
  values: { 'lines.nowGlow': 1, ...values },
})
let next = 0
const newId = () => `stage-${++next}`

describe('migrateLooksToStages (milestone 11.6)', () => {
  const current = withSetting(DEFAULT_SETTINGS, 'camera.tiltDeg', 40)

  it('keeps what is on screen and makes a stage of each other stage, identical ones once', () => {
    const { stages } = migrateLooksToStages(
      [
        look('Same', '2026-01-01', { 'camera.tiltDeg': 40 }),
        look('Wide', '2026-01-02', { 'camera.tiltDeg': 60, 'keyboard.gap': 0.1 }),
        look('Wide again', '2026-01-03', { 'camera.tiltDeg': 60, 'keyboard.gap': 0.1 }),
        look('Close', '2026-01-04', { 'camera.tiltDeg': 75 }),
      ],
      current,
      'desktop',
      newId,
      NOW,
    )
    expect(stages.map((s) => s.name)).toEqual(['Wide stage', 'Close stage'])
    expect(stages[0]?.values).toMatchObject({ 'camera.tiltDeg': 60, 'keyboard.gap': 0.1 })
    // A key the look lacked takes the default.
    expect(stages[1]?.values['camera.pan']).toBe(DEFAULT_SETTINGS.camera.pan)
  })

  it('names after the first look in the order saved', () => {
    const { stages } = migrateLooksToStages(
      [
        look('Later', '2026-02-01', { 'camera.tiltDeg': 60 }),
        look('Earlier', '2026-01-01', { 'camera.tiltDeg': 60 }),
      ],
      current,
      'desktop',
      newId,
    )
    expect(stages.map((s) => s.name)).toEqual(['Earlier stage'])
  })

  it('strips every stage key from the looks and keeps the rest', () => {
    const { looks } = migrateLooksToStages(
      [look('A', '2026-01-01', { 'camera.tiltDeg': 60, 'highway.lookAheadBeats': 12 })],
      current,
      'desktop',
      newId,
    )
    expect(looks[0]?.values).toEqual({ 'lines.nowGlow': 1 })
  })

  it('a look with no stage key (written by hand) gives no stage', () => {
    expect(
      migrateLooksToStages([look('A', '2026-01-01', {})], current, 'desktop', newId).stages,
    ).toEqual([])
  })
})
