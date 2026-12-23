import { sameSettingValue } from '../looks/lookValues'
import type { DeviceClass } from '../settings/DeviceClass'
import type { PlayerSettings } from '../settings/PlayerSettings'
import { restoreValues, type SettingValues } from '../settings/settingGroups'
import type { SettingKey } from '../settings/SettingKey'
import { defaultValue, readSetting } from '../settings/settingValues'
import type { Stage } from './Stage'
import { STAGE_KEYS } from './STAGE_KEYS'

/** The stage on screen now, as a new stage (every stage key, nothing else). */
export function captureStage(
  settings: PlayerSettings,
  id: string,
  name: string,
  now = new Date().toISOString(),
  createdAt = now,
): Stage {
  return {
    id,
    name,
    createdAt,
    updatedAt: now,
    values: Object.fromEntries(STAGE_KEYS.map((key) => [key, readSetting(settings, key)])),
  }
}

/** A stage's value for a key: its own, else the device's default (stages are self-contained). */
export function stageValue(
  stage: Stage,
  key: SettingKey,
  device: DeviceClass = 'desktop',
): unknown {
  return key in stage.values ? stage.values[key] : defaultValue(key, device)
}

/**
 * The settings a stage gives on top of `base`: every stage key from the stage (missing ones
 * from the device's defaults), every look and device key kept. Pure, so a playlist can use it
 * as a temporary overlay.
 */
export function stageSettings(
  base: PlayerSettings,
  stage: Stage,
  device: DeviceClass = 'desktop',
): PlayerSettings {
  return restoreValues(
    base,
    new Map(STAGE_KEYS.map((key) => [key, stageValue(stage, key, device)])),
  )
}

/** Settings with the stage applied; `previous` holds what it replaced, for Undo. */
export function applyStage(
  settings: PlayerSettings,
  stage: Stage,
  device: DeviceClass = 'desktop',
): { readonly settings: PlayerSettings; readonly previous: SettingValues } {
  const previous = new Map<SettingKey, unknown>(
    STAGE_KEYS.map((key) => [key, readSetting(settings, key)]),
  )
  return { settings: stageSettings(settings, stage, device), previous }
}

/** True when the stage keys on screen differ from the stage ("⟨Stage⟩ · modified"). */
export function isStageModified(
  settings: PlayerSettings,
  stage: Stage,
  device: DeviceClass = 'desktop',
): boolean {
  return STAGE_KEYS.some(
    (key) => !sameSettingValue(key, readSetting(settings, key), stageValue(stage, key, device)),
  )
}

/** True when two stages give the same view (names, ids and dates aside). */
export function sameStageValues(a: Stage, b: Stage, device: DeviceClass = 'desktop'): boolean {
  return STAGE_KEYS.every((key) =>
    sameSettingValue(key, stageValue(a, key, device), stageValue(b, key, device)),
  )
}
