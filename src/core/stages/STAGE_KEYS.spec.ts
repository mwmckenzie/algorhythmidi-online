// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { COST_KEYS } from '../looks/COST_KEYS'
import { LOOK_KEYS } from '../looks/LOOK_KEYS'
import type { SettingKey } from '../settings/SettingKey'
import { settingGroupKeys } from '../settings/settingGroups'
import { UNUSED_SETTINGS } from '../settings/UNUSED_SETTINGS'
import { settingDefinition } from '../settings/settingValues'
import { GLOBAL_KEYS } from './GLOBAL_KEYS'
import { STAGE_KEYS } from './STAGE_KEYS'

describe('the playfield key partition (milestone 11.6)', () => {
  const sidebar = settingGroupKeys({ kind: 'sidebar' })
  /** Look files carry the loop's look and a few more for PianoMeister; the panel leaves them out. */
  const shown = (key: SettingKey) => !key.startsWith('loop.') && !UNUSED_SETTINGS.has(key)

  it('stage, look and cost keys are disjoint and cover every setting the sidebar shows', () => {
    const all = [...STAGE_KEYS, ...LOOK_KEYS, ...COST_KEYS]
    expect(new Set(all).size).toBe(all.length)
    expect(all.filter(shown).sort()).toEqual([...sidebar].sort())
  })

  it('are the sidebar tabs: Stage, Look and Device', () => {
    expect(settingGroupKeys({ kind: 'sidebarTab', id: 'stage' })).toEqual(STAGE_KEYS)
    expect(settingGroupKeys({ kind: 'sidebarTab', id: 'look' })).toEqual(LOOK_KEYS.filter(shown))
    expect(new Set(settingGroupKeys({ kind: 'sidebarTab', id: 'device' }))).toEqual(COST_KEYS)
  })

  it('the stage is the camera, the look-ahead and the keyboard', () => {
    expect(
      STAGE_KEYS.every(
        (k) =>
          k.startsWith('camera.') || k.startsWith('keyboard.') || k === 'highway.lookAheadBeats',
      ),
    ).toBe(true)
    expect(STAGE_KEYS).toHaveLength(15)
    // 25 since milestone 11 Phase 3b: render.autoStepDown.
    expect(GLOBAL_KEYS.size).toBe(25)
  })

  it('bloom strength, radius and threshold are the look’s, in Effects', () => {
    for (const key of [
      'render.bloomStrength',
      'render.bloomRadius',
      'render.bloomThreshold',
    ] as const) {
      expect(LOOK_KEYS).toContain(key)
      expect(settingGroupKeys({ kind: 'section', id: 'effects' })).toContain(key)
    }
  })

  it('every look setting sits under a subheading in its fold (review round 1)', () => {
    expect(LOOK_KEYS.filter((key) => settingDefinition(key).group === undefined)).toEqual([])
  })
})
