import type { Look } from '../looks/Look'
import { sameSettingValue } from '../looks/lookValues'
import { uniqueLookName } from '../looks/uniqueLookName'
import type { DeviceClass } from '../settings/DeviceClass'
import type { PlayerSettings } from '../settings/PlayerSettings'
import type { SettingKey } from '../settings/SettingKey'
import { defaultValue, readSetting } from '../settings/settingValues'
import { readStageValues } from './readStageValues'
import type { Stage } from './Stage'
import { STAGE_KEYS } from './STAGE_KEYS'

/**
 * Saved looks give up their stage (milestone 11.6, the migration): each look loses its camera,
 * look-ahead and keyboard values, and every distinct set of them that differs from what's on
 * screen (`current`, which stays) becomes a stage named "⟨Look⟩ stage", so nothing anyone tuned
 * is lost. Identical sets make one stage, named after the first look (in the order saved). A
 * look that holds no stage key at all (written by hand) gives none. Pure.
 */
export function migrateLooksToStages(
  looks: readonly Look[],
  current: PlayerSettings,
  device: DeviceClass,
  newId: () => string,
  now = new Date().toISOString(),
): { readonly looks: readonly Look[]; readonly stages: readonly Stage[] } {
  const stages: Stage[] = []
  const names = new Set<string>()
  const ordered = [...looks].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  for (const look of ordered) {
    const own = readStageValues(look.values)
    if (Object.keys(own).length === 0) continue
    const full = new Map<SettingKey, unknown>(
      STAGE_KEYS.map((key) => [key, key in own ? own[key] : defaultValue(key, device)]),
    )
    const same = (values: (key: SettingKey) => unknown) =>
      STAGE_KEYS.every((key) => sameSettingValue(key, full.get(key), values(key)))
    if (same((key) => readSetting(current, key))) continue
    if (stages.some((stage) => same((key) => stage.values[key]))) continue
    const name = uniqueLookName(`${look.name} stage`, names)
    names.add(name.toLowerCase())
    stages.push({
      id: newId(),
      name,
      createdAt: now,
      updatedAt: now,
      values: Object.fromEntries(full),
    })
  }
  const stripped = looks.map((look) => ({
    ...look,
    values: Object.fromEntries(
      Object.entries(look.values).filter(([key]) => !STAGE_KEYS.includes(key as SettingKey)),
    ),
  }))
  return { looks: stripped, stages }
}
