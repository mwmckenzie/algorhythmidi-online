// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { DEFAULT_SETTINGS } from '../settings/DEFAULT_SETTINGS'
import { SETTINGS_VERSION } from '../settings/loadSettings'
import { withSetting } from '../settings/settingValues'
import { readStageFile } from './readStageFile'
import { stageFileName } from './stageFileName'
import { captureStage } from './stageValues'
import { STAGE_KEYS } from './STAGE_KEYS'
import { toStageFile } from './toStageFile'

const NOW = '2026-12-10T10:00:00.000Z'
let next = 0
const newId = () => `new-${++next}`
const desk = captureStage(withSetting(DEFAULT_SETTINGS, 'camera.tiltDeg', 60), 'desk', 'Desk', NOW)

describe('stage files (milestone 11.6)', () => {
  it('round trip: what is written reads back the same', () => {
    const file = JSON.parse(JSON.stringify(toStageFile([desk])))
    expect(file).toMatchObject({ format: 'pianomeister-stage', version: SETTINGS_VERSION })
    const read = readStageFile(file, [], newId, NOW)
    expect(read.ok && read.stages).toEqual([desk])
  })

  it('drops look, cost and unknown keys, clamps numbers, defaults wrong types', () => {
    const read = readStageFile(
      {
        format: 'pianomeister-stage',
        version: SETTINGS_VERSION,
        stages: [
          {
            id: 's',
            name: ' Sofa ',
            createdAt: NOW,
            settings: {
              camera: { tiltDeg: 5, pan: 'left' },
              lines: { nowGlow: 2 },
              render: { quality: 'high' },
              nope: { a: 1 },
            },
          },
        ],
      },
      [],
      newId,
      NOW,
    )
    expect(read.ok && read.stages[0]).toMatchObject({
      name: 'Sofa',
      values: { 'camera.tiltDeg': 25, 'camera.pan': DEFAULT_SETTINGS.camera.pan },
    })
    expect(read.ok && Object.keys(read.stages[0]!.values).sort()).toEqual(
      ['camera.pan', 'camera.tiltDeg'].sort(),
    )
    expect(read.ok && STAGE_KEYS.includes('camera.pan')).toBe(true)
  })

  it('never overwrites: a taken name becomes "Name (2)", a taken id gets a new one', () => {
    const read = readStageFile(toStageFile([desk]), [desk], newId, NOW)
    expect(read.ok && read.stages[0]?.name).toBe('Desk (2)')
    expect(read.ok && read.stages[0]?.id).not.toBe('desk')
    expect(read.ok && read.idMap.get('desk')).toBe(read.ok ? read.stages[0]?.id : null)
  })

  it('a backup skips a stage already here with the same values', () => {
    const read = readStageFile(toStageFile([desk]), [desk], newId, NOW, true)
    expect(read.ok && [read.stages.length, read.skipped]).toEqual([0, 1])
  })

  it('refuses a newer version, another format, or no stages', () => {
    const file = toStageFile([desk])
    expect(readStageFile({ ...file, version: SETTINGS_VERSION + 1 }, [], newId)).toEqual({
      ok: false,
      error: 'newer',
    })
    expect(readStageFile({ ...file, format: 'pianomeister-look' }, [], newId)).toEqual({
      ok: false,
      error: 'notStageFile',
    })
    expect(readStageFile({ ...file, stages: [] }, [], newId)).toEqual({ ok: false, error: 'empty' })
  })

  it('names files <name>.pmstage.json', () => {
    expect(stageFileName('Sofa: wide')).toBe('Sofa- wide.pmstage.json')
    expect(stageFileName('  ')).toBe('stage.pmstage.json')
    expect(stageFileName(String.raw`Desk\Left/Right`)).toBe('Desk-Left-Right.pmstage.json')
  })
})
