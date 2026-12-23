// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { DEFAULT_SETTINGS } from '../settings/DEFAULT_SETTINGS'
import { defaultValue, readSetting, withSetting } from '../settings/settingValues'
import type { SettingKey } from '../settings/SettingKey'
import { V16_LOOK_DEFAULTS } from '../settings/V16_LOOK_DEFAULTS'
import { BUILT_IN_LOOKS } from './BUILT_IN_LOOKS'
import { DEFAULT_LOOK_ID } from './DEFAULT_LOOK_ID'
import { DEFAULT_LOOK_VALUES } from './DEFAULT_LOOK_VALUES'
import type { Look } from './Look'
import {
  adoptScreen,
  isEdited,
  originalValues,
  pinValues,
  resetToOriginal,
  shownLook,
  shownLooks,
  unpinKeys,
  withFreeNames,
  withOriginal,
  writeLookValues,
} from './lookEditing'
import type { LooksState } from './LooksState'
import { LOOK_KEYS } from './LOOK_KEYS'
import { activeLook, captureLook, lookSettings } from './lookValues'

const NOW = '2026-12-18T12:00:00.000Z'
const STUDY = 'builtin:study'
const builtIn = (id: string) => BUILT_IN_LOOKS.find((l) => l.id === id)!
const saved = (id: string, values: Look['values']): Look => ({
  id,
  name: id,
  builtIn: false,
  createdAt: NOW,
  updatedAt: NOW,
  values,
  original: values,
})
const state = (over: Partial<LooksState> = {}): LooksState => ({
  active: STUDY,
  saved: [],
  edits: {},
  pins: {},
  ...over,
})
const glow = (value: number) => new Map<SettingKey, unknown>([['lines.nowGlow', value]])

describe('the Default look (fix(m9))', () => {
  it('is first, holds every look key, and its values are the registry’s defaults', () => {
    expect(BUILT_IN_LOOKS[0]?.id).toBe(DEFAULT_LOOK_ID)
    expect(Object.keys(DEFAULT_LOOK_VALUES).sort()).toEqual([...LOOK_KEYS].sort())
    for (const key of LOOK_KEYS) expect(DEFAULT_LOOK_VALUES[key]).toEqual(defaultValue(key))
    expect(lookSettings(DEFAULT_SETTINGS, builtIn(DEFAULT_LOOK_ID))).toEqual(DEFAULT_SETTINGS)
  })

  it('uses the built-in set "7 Color Default", with no copy of its own', () => {
    expect(DEFAULT_LOOK_VALUES['notes.palette']).toBe('sevenColour')
    expect(DEFAULT_LOOK_VALUES['notes.paletteSaved']).toBeNull()
  })

  it('keeps the old defaults only for keys whose default changed', () => {
    for (const [key, old] of Object.entries(V16_LOOK_DEFAULTS)) {
      expect(old).not.toEqual(defaultValue(key as SettingKey))
    }
  })
})

describe('writing a change (autosave)', () => {
  it('goes into a built-in’s edits; back at the shipped value, it drops out', () => {
    const edited = writeLookValues(state(), glow(2.5))
    expect(edited.edits).toEqual({ [STUDY]: { 'lines.nowGlow': 2.5 } })
    const back = writeLookValues(edited, glow(builtIn(STUDY).values['lines.nowGlow'] as number))
    expect(back.edits).toEqual({})
  })

  it('goes into a saved look’s values, its original kept', () => {
    const mine = saved('mine', { 'lines.nowGlow': 1 })
    const next = writeLookValues(state({ active: 'mine', saved: [mine] }), glow(2), 'desktop', NOW)
    expect(next.saved[0]?.values['lines.nowGlow']).toBe(2)
    expect(next.saved[0]?.original).toEqual({ 'lines.nowGlow': 1 })
    expect(isEdited(next.saved[0]!)).toBe(true)
  })

  it('goes into the pin when the setting is pinned, and no look changes', () => {
    const next = writeLookValues(state({ pins: { 'lines.nowGlow': 1 } }), glow(2))
    expect(next.pins).toEqual({ 'lines.nowGlow': 2 })
    expect(next.edits).toEqual({})
  })
})

describe('edited, shown and reset', () => {
  it('a look is edited when it differs from its original; pins don’t count', () => {
    const study = builtIn(STUDY)
    expect(isEdited(study, {})).toBe(false)
    expect(isEdited(study, { [STUDY]: { 'lines.nowGlow': 2.5 } })).toBe(true)
    const pinned = state({ pins: { 'lines.nowGlow': 2.5 } })
    expect(isEdited(study, pinned.edits)).toBe(false)
    expect(shownLook(study, pinned).values['lines.nowGlow']).toBe(2.5)
  })

  it('a built-in’s original is its shipped values, even with its edits on top', () => {
    const current = activeLook(state({ edits: { [STUDY]: { 'lines.nowGlow': 2.5 } } }))!
    expect(current.values['lines.nowGlow']).toBe(2.5)
    expect(originalValues(current)).toBe(builtIn(STUDY).values)
  })

  it('Reset to original clears a built-in’s edits or a saved look’s changes; pins stay', () => {
    const mine = { ...saved('mine', { 'lines.nowGlow': 1 }), values: { 'lines.nowGlow': 3 } }
    const before = state({
      saved: [mine],
      edits: { [STUDY]: { 'lines.nowGlow': 2.5 } },
      pins: { 'render.bloomStrength': 0.4 },
    })
    expect(resetToOriginal(before, STUDY).edits).toEqual({})
    const reset = resetToOriginal(before, 'mine', NOW)
    expect(reset.saved[0]?.values).toEqual({ 'lines.nowGlow': 1 })
    expect(reset.pins).toEqual({ 'render.bloomStrength': 0.4 })
  })

  it('pins and unpins; playlists see every look with the pins written in', () => {
    const pinned = pinValues(state(), glow(1.5))
    expect(shownLooks(pinned).every((l) => l.values['lines.nowGlow'] === 1.5)).toBe(true)
    expect(unpinKeys(pinned, ['lines.nowGlow']).pins).toEqual({})
  })
})

describe('adopting what’s on screen (load, the fix(m9) upgrade)', () => {
  it('writes a built-in’s differences into its edits, and pins take the screen’s value', () => {
    const screen = withSetting(
      withSetting(lookSettings(DEFAULT_SETTINGS, builtIn(STUDY)), 'lines.nowGlow', 2.5),
      'render.bloomStrength',
      0.9,
    )
    const next = adoptScreen(state({ pins: { 'render.bloomStrength': 0.4 } }), screen)
    expect(next.edits).toEqual({ [STUDY]: { 'lines.nowGlow': 2.5 } })
    expect(next.pins).toEqual({ 'render.bloomStrength': 0.9 })
  })

  it('writes a saved look’s differences into its values; an agreeing state is left alone', () => {
    const mine = { ...captureLook(DEFAULT_SETTINGS, 'mine', 'Mine'), original: {} }
    const agreeing = state({ active: 'mine', saved: [mine] })
    expect(adoptScreen(agreeing, DEFAULT_SETTINGS).saved[0]).toBe(mine)
    const screen = withSetting(DEFAULT_SETTINGS, 'lines.nowGlow', 2.5)
    expect(adoptScreen(agreeing, screen).saved[0]?.values['lines.nowGlow']).toBe(2.5)
  })

  it('gives a look from before an original, with the old defaults where it lacked them', () => {
    const old: Look = { ...saved('old', { 'lines.nowGlow': 1 }), original: undefined }
    const read = withOriginal(old)
    expect(read.values['colors.background']).toBe(V16_LOOK_DEFAULTS['colors.background'])
    expect(read.values['lines.nowGlow']).toBe(1)
    expect(read.original).toBe(read.values)
    expect(readSetting(lookSettings(DEFAULT_SETTINGS, read), 'pedal.show')).toBe(true)
    expect(withOriginal(read)).toBe(read)
  })

  it('renames a saved look called like a built-in ("Default" before it was one)', () => {
    const named = { ...saved('mine', {}), name: 'default' }
    expect(withFreeNames([named, saved('other', {})]).map((l) => l.name)).toEqual([
      'default (2)',
      'other',
    ])
  })
})
