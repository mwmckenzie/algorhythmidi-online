import 'fake-indexeddb/auto'

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { BUILT_IN_LOOKS } from '@/core/looks/BUILT_IN_LOOKS'
import { DEFAULT_LOOK_ID } from '@/core/looks/DEFAULT_LOOK_ID'
import type { Look } from '@/core/looks/Look'
import { isEdited } from '@/core/looks/lookEditing'
import { activeLook, allLooks, captureLook, lookSettings } from '@/core/looks/lookValues'
import { DEFAULT_SETTINGS } from '@/core/settings/DEFAULT_SETTINGS'
import { withSetting } from '@/core/settings/settingValues'
import { captureStage } from '@/core/stages/stageValues'
import { Looks } from '@/data/Looks'
import { Stages } from '@/data/Stages'

import { appDatabase } from './appDatabase'
import { useSettingsStore } from './settingsStore'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('settings store: the listening overlay (milestone 11.6)', () => {
  it('keeps a stage change made while listening temporary, as a look change', () => {
    const store = useSettingsStore()
    const own = store.settings
    store.setOverlay(withSetting(own, 'lines.nowGlow', 2.5))
    store.replace(withSetting(store.settings, 'camera.tiltDeg', 70))
    expect(store.settings.camera.tiltDeg).toBe(70)
    expect(store.ownSettings().camera.tiltDeg).toBe(own.camera.tiltDeg)
    store.endOverlay()
    expect(store.settings.camera.tiltDeg).toBe(own.camera.tiltDeg)
    expect(store.settings.lines.nowGlow).toBe(own.lines.nowGlow)
  })
})

describe('settings store: look editing (fix(m9))', () => {
  const STUDY = 'builtin:study'
  const CLASSIC = 'builtin:classic'
  const shipped = (id: string, key: 'lines.nowGlow' | 'render.bloomStrength') =>
    BUILT_IN_LOOKS.find((l) => l.id === id)!.values[key]

  it('starts a new player on Default, whose values are the defaults', () => {
    const store = useSettingsStore()
    expect(store.looks.active).toBe(DEFAULT_LOOK_ID)
    expect(store.settings).toEqual(DEFAULT_SETTINGS)
    expect(isEdited(activeLook(store.looks)!, store.looks.edits)).toBe(false)
  })

  it('saves a change into the picked built-in, kept across switching away and back', () => {
    const store = useSettingsStore()
    store.pickLook(STUDY)
    store.set('lines.nowGlow', 2.5)
    expect(store.looks.edits?.[STUDY]).toEqual({ 'lines.nowGlow': 2.5 })
    store.pickLook(CLASSIC)
    expect(store.settings.lines.nowGlow).toBe(shipped(CLASSIC, 'lines.nowGlow'))
    store.pickLook(STUDY)
    expect(store.settings.lines.nowGlow).toBe(2.5)
    expect(isEdited(activeLook(store.looks)!, store.looks.edits)).toBe(true)
  })

  it('a setting reset goes back to the look’s original, and drops out of "edited"', () => {
    const store = useSettingsStore()
    store.pickLook(STUDY)
    store.set('lines.nowGlow', 2.5)
    expect(store.isDefault('lines.nowGlow')).toBe(false)
    store.reset('lines.nowGlow')
    expect(store.settings.lines.nowGlow).toBe(shipped(STUDY, 'lines.nowGlow'))
    expect(store.isDefault('lines.nowGlow')).toBe(true)
    expect(store.looks.edits?.[STUDY]).toBeUndefined()
  })

  it('saves a change into the picked saved look (its original stays) and writes it', async () => {
    const store = useSettingsStore()
    const captured = captureLook(store.settings, 'mine', 'Mine')
    const mine: Look = { ...captured, original: captured.values }
    store.setLooks({ ...store.looks, active: mine.id, saved: [mine] })
    await vi.waitFor(() => expect(store.looks.active).toBe('mine'))
    store.set('lines.nowGlow', 1.5)
    const now = store.looks.saved[0]!
    expect(now.values['lines.nowGlow']).toBe(1.5)
    expect(now.original?.['lines.nowGlow']).toBe(captured.values['lines.nowGlow'])
    expect(isEdited(now)).toBe(true)
    store.flushLooks()
    await vi.waitFor(async () => {
      const stored = await new Looks(appDatabase()).list()
      expect(stored.find((l) => l.id === 'mine')?.values['lines.nowGlow']).toBe(1.5)
    })
  })

  it('Reset to original puts the look back and leaves a pin alone; Undo restores the changes', () => {
    const store = useSettingsStore()
    store.pickLook(STUDY)
    store.set('render.bloomStrength', 1.2)
    store.pin('render.bloomStrength')
    store.set('lines.nowGlow', 2.5)
    const undo = store.resetLook(STUDY)
    expect(store.settings.lines.nowGlow).toBe(shipped(STUDY, 'lines.nowGlow'))
    expect(store.settings.render.bloomStrength).toBe(1.2)
    undo()
    expect(store.settings.lines.nowGlow).toBe(2.5)
  })

  it('a pinned setting is the same in every look; unpinning gives each look its own back', () => {
    const store = useSettingsStore()
    store.pickLook(STUDY)
    store.set('lines.nowGlow', 2.75)
    expect(store.pin('lines.nowGlow')).toEqual(['lines.nowGlow'])
    expect('lines.nowGlow' in store.pins).toBe(true)
    store.pickLook(CLASSIC)
    expect(store.settings.lines.nowGlow).toBe(2.75)
    // A change anywhere is a change everywhere, and no look's own value moves.
    store.set('lines.nowGlow', 1.25)
    expect(store.looks.edits?.[CLASSIC]).toBeUndefined()
    store.pickLook(STUDY)
    expect(store.settings.lines.nowGlow).toBe(1.25)
    store.unpin('lines.nowGlow')
    expect('lines.nowGlow' in store.pins).toBe(false)
    // Study's own value is the one it had when it was pinned.
    expect(store.settings.lines.nowGlow).toBe(2.75)
    store.pickLook(CLASSIC)
    expect(store.settings.lines.nowGlow).toBe(shipped(CLASSIC, 'lines.nowGlow'))
  })

  it('keeps edits and pins with the settings across a reload', async () => {
    const store = useSettingsStore()
    store.pickLook(STUDY)
    store.set('lines.nowGlow', 2.5)
    store.pin('render.bloomStrength')
    await nextTick()
    setActivePinia(createPinia())
    const again = useSettingsStore()
    expect(again.looks.active).toBe(STUDY)
    expect(again.looks.edits?.[STUDY]).toEqual({ 'lines.nowGlow': 2.5 })
    expect(Object.keys(again.pins)).toEqual(['render.bloomStrength'])
  })

  it('upgrades a v16 store: no look picked becomes "My look"; overrides become pins', () => {
    const screen = withSetting(DEFAULT_SETTINGS, 'lines.nowGlow', 1.75)
    localStorage.setItem(
      'algorhythmidi.settings',
      JSON.stringify({
        version: 16,
        settings: screen,
        looks: {
          active: null,
          saved: [],
          overrides: {
            [STUDY]: { 'render.bloomStrength': 0.45 },
            [CLASSIC]: { 'render.bloomStrength': 0.45 },
          },
        },
      }),
    )
    const store = useSettingsStore()
    const picked = store.looks.saved.find((l) => l.id === store.looks.active)
    expect(picked?.name).toBe('My look')
    expect(picked?.original?.['lines.nowGlow']).toBe(1.75)
    expect(store.settings.lines.nowGlow).toBe(1.75)
    expect(store.pins).toEqual({ 'render.bloomStrength': 0.45 })
    expect(store.looks.edits).toEqual({})
  })

  it('upgrades a v16 store on a built-in with unsaved changes: they become its edits', async () => {
    const study = BUILT_IN_LOOKS.find((l) => l.id === STUDY)!
    const screen = withSetting(lookSettings(DEFAULT_SETTINGS, study), 'lines.nowGlow', 2.25)
    localStorage.setItem(
      'algorhythmidi.settings',
      JSON.stringify({ version: 16, settings: screen, looks: { active: STUDY, saved: [] } }),
    )
    const store = useSettingsStore()
    expect(store.settings.lines.nowGlow).toBe(2.25)
    await vi.waitFor(() => expect(store.looks.edits?.[STUDY]).toEqual({ 'lines.nowGlow': 2.25 }))
  })

  it('always lists Default; deleting the picked saved look picks it', () => {
    const store = useSettingsStore()
    const mine = captureLook(store.settings, 'gone', 'Gone')
    store.showLooks({ ...store.looks, active: mine.id, saved: [mine] })
    expect(allLooks(store.looks)[0]?.id).toBe(DEFAULT_LOOK_ID)
    store.showLooks({ ...store.looks, active: DEFAULT_LOOK_ID, saved: [] })
    expect(allLooks(store.looks)[0]?.id).toBe(DEFAULT_LOOK_ID)
    expect(store.settings).toEqual(DEFAULT_SETTINGS)
  })
})

/** The picked look and stage as localStorage holds them: what a reload would read. */
function storedPicks(): { readonly look: string | null; readonly stage: string | null } {
  const raw = JSON.parse(localStorage.getItem('algorhythmidi.settings') ?? '{}') as {
    looks?: { active?: string | null }
    stages?: { active?: string | null }
  }
  return { look: raw.looks?.active ?? null, stage: raw.stages?.active ?? null }
}

describe('settings store: a pick waits for its write (fix(m9.1))', () => {
  it('stores the pick of a new look only once the database has it', async () => {
    const store = useSettingsStore()
    const look = captureLook(store.settings, 'fix-m9-1-look', 'Saved just now')
    store.setLooks({ ...store.looks, active: look.id, saved: [...store.looks.saved, look] })
    await nextTick()
    // A reload straight after saving reads this: never a look the database may not have yet.
    expect(storedPicks().look).not.toBe(look.id)
    await vi.waitFor(() => expect(store.looks.active).toBe(look.id))
    expect((await new Looks(appDatabase()).list()).map((l) => l.id)).toContain(look.id)
    await nextTick()
    expect(storedPicks().look).toBe(look.id)
  })

  it('a look picked while the write is pending stays picked', async () => {
    const store = useSettingsStore()
    const look = captureLook(store.settings, 'fix-m9-1-later', 'Saved, then another picked')
    store.setLooks({ ...store.looks, active: look.id, saved: [...store.looks.saved, look] })
    store.setLooks({ ...store.looks, active: 'builtin:study' })
    await vi.waitFor(async () =>
      expect((await new Looks(appDatabase()).list()).map((l) => l.id)).toContain(look.id),
    )
    await nextTick()
    expect(store.looks.active).toBe('builtin:study')
  })

  it('stores the pick of a new stage only once the database has it', async () => {
    const store = useSettingsStore()
    const stage = captureStage(store.settings, 'fix-m9-1-stage', 'Stage saved just now')
    store.setStages({ active: stage.id, saved: [...store.stages.saved, stage] })
    await nextTick()
    expect(storedPicks().stage).not.toBe(stage.id)
    await vi.waitFor(() => expect(store.stages.active).toBe(stage.id))
    expect((await new Stages(appDatabase()).list()).map((s) => s.id)).toContain(stage.id)
    await nextTick()
    expect(storedPicks().stage).toBe(stage.id)
  })
})
