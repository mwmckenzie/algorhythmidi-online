// @vitest-environment node
import 'fake-indexeddb/auto'

import { Dexie } from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'

import { captureLook } from '@/core/looks/lookValues'
import { DEFAULT_SETTINGS } from '@/core/settings/DEFAULT_SETTINGS'
import { withSetting } from '@/core/settings/settingValues'
import { migrateLooksToStages } from '@/core/stages/migrateLooksToStages'
import { captureStage } from '@/core/stages/stageValues'

import { Looks } from './Looks'
import { AlgorhythmidiDb } from './AlgorhythmidiDb'
import { Stages } from './Stages'

let name = ''
let count = 0

afterEach(async () => {
  await Dexie.delete(name)
})

function open(): { db: AlgorhythmidiDb; looks: Looks; stages: Stages } {
  name = `stages-${++count}`
  const db = new AlgorhythmidiDb(name)
  return { db, looks: new Looks(db), stages: new Stages(db) }
}

describe('Stages (milestone 11.6)', () => {
  it('stores, lists in the order saved, updates and deletes', async () => {
    const { db, stages } = open()
    const a = captureStage(DEFAULT_SETTINGS, 'a', 'A', '2026-12-01T00:00:00.000Z')
    const b = captureStage(DEFAULT_SETTINGS, 'b', 'B', '2026-12-02T00:00:00.000Z')
    await stages.put(b)
    await stages.put(a)
    expect((await stages.list()).map((s) => s.id)).toEqual(['a', 'b'])
    await stages.put({ ...a, name: 'A2' })
    await stages.delete('b')
    expect((await stages.list()).map((s) => s.name)).toEqual(['A2'])
    db.close()
  })

  it('makes stages of the saved looks once, stripping their stage keys', async () => {
    const { db, looks, stages } = open()
    // A look saved before milestone 11.6 still holds its camera.
    const wide = {
      ...captureLook(DEFAULT_SETTINGS, 'w', 'Wide'),
      values: {
        ...captureLook(DEFAULT_SETTINGS, 'w', 'Wide').values,
        'camera.tiltDeg': 70,
      },
    }
    await looks.put(wide)
    const current = withSetting(DEFAULT_SETTINGS, 'camera.tiltDeg', 40)
    let next = 0
    const split = (all: Parameters<typeof migrateLooksToStages>[0]) =>
      migrateLooksToStages(all, current, 'desktop', () => `s${++next}`)
    expect(await stages.adoptFromLooks(split)).toBe(true)
    expect((await stages.list()).map((s) => [s.name, s.values['camera.tiltDeg']])).toEqual([
      ['Wide stage', 70],
    ])
    expect('camera.tiltDeg' in (await looks.list())[0]!.values).toBe(false)
    // Only once.
    expect(await stages.adoptFromLooks(split)).toBe(false)
    expect(await stages.list()).toHaveLength(1)
    db.close()
  })
})
