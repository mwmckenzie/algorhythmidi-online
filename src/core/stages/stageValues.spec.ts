// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { COST_KEYS } from '../looks/COST_KEYS'
import { LOOK_KEYS } from '../looks/LOOK_KEYS'
import { DEFAULT_SETTINGS, defaultSettings } from '../settings/DEFAULT_SETTINGS'
import { restoreValues } from '../settings/settingGroups'
import { readSetting, withSetting } from '../settings/settingValues'
import type { Stage } from './Stage'
import {
  applyStage,
  captureStage,
  isStageModified,
  sameStageValues,
  stageSettings,
} from './stageValues'
import { STAGE_KEYS } from './STAGE_KEYS'

const NOW = '2026-12-10T10:00:00.000Z'
const desk = captureStage(withSetting(DEFAULT_SETTINGS, 'camera.tiltDeg', 60), 'desk', 'Desk', NOW)

describe('stages (milestone 11.6)', () => {
  it('capture every stage key and nothing else', () => {
    expect(Object.keys(desk.values).sort()).toEqual([...STAGE_KEYS].sort())
    expect(desk).toMatchObject({ id: 'desk', name: 'Desk', createdAt: NOW, updatedAt: NOW })
  })

  it('applying one sets the stage, never a look or cost key, and Undo restores it', () => {
    const before = withSetting(
      withSetting(defaultSettings('tablet'), 'lines.nowGlow', 2),
      'render.scale',
      1.5,
    )
    const { settings, previous } = applyStage(before, desk, 'tablet')
    expect(settings.camera.tiltDeg).toBe(60)
    for (const key of [...LOOK_KEYS, ...COST_KEYS]) {
      expect(readSetting(settings, key)).toEqual(readSetting(before, key))
    }
    expect(restoreValues(settings, previous)).toEqual(before)
  })

  it('is self-contained: a key the stage lacks takes the device default', () => {
    const partial: Stage = { ...desk, values: { 'camera.pan': 3 } }
    const out = stageSettings(withSetting(DEFAULT_SETTINGS, 'camera.tiltDeg', 70), partial)
    expect(out.camera.pan).toBe(3)
    expect(out.camera.tiltDeg).toBe(DEFAULT_SETTINGS.camera.tiltDeg)
    expect(isStageModified(out, partial)).toBe(false)
  })

  it('stays pure', () => {
    const base = structuredClone(DEFAULT_SETTINGS)
    stageSettings(base, desk)
    expect(base).toEqual(DEFAULT_SETTINGS)
  })

  it('is modified by a stage key only', () => {
    const { settings } = applyStage(DEFAULT_SETTINGS, desk)
    expect(isStageModified(settings, desk)).toBe(false)
    expect(isStageModified(withSetting(settings, 'keyboard.gap', 0.1), desk)).toBe(true)
    expect(isStageModified(withSetting(settings, 'lines.nowGlow', 2), desk)).toBe(false)
  })

  it('compares stages by the view they give', () => {
    expect(sameStageValues(desk, { ...desk, id: 'x', name: 'X' })).toBe(true)
    const pan = captureStage(withSetting(DEFAULT_SETTINGS, 'camera.pan', 2), 'p', 'P')
    expect(sameStageValues(desk, pan)).toBe(false)
  })
})
