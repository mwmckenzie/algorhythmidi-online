import type { PlayerSettings } from '../settings/PlayerSettings'
import type { SettingKey } from '../settings/SettingKey'
import { SETTING_KEYS } from '../settings/SETTING_KEYS'
import { readSetting, settingDefinition } from '../settings/settingValues'

/** The note colours' keys that go with the set (decision 129): the copy, Mono and Two-tone. */
const PALETTE_KEYS: readonly SettingKey[] = [
  'notes.paletteSaved',
  'notes.paletteMono',
  'notes.paletteWhite',
  'notes.paletteBlack',
]

/**
 * The keys "Set for all looks" sets with `key` (milestone 11.6, plan answer 11): a colour choice
 * on Custom brings its custom colour (`…Color` → `…Custom`, or `…A` → `…ACustom`); Note colours
 * bring the look's copy of a custom set and the Mono and Two-tone colours. Otherwise only `key`.
 */
export function linkedLookKeys(key: SettingKey, settings: PlayerSettings): readonly SettingKey[] {
  if (key === 'notes.palette') return [key, ...PALETTE_KEYS]
  const def = settingDefinition(key)
  if (def.kind !== 'choice' || readSetting(settings, key) !== 'custom') return [key]
  const custom = customKeyOf(key)
  return custom === null ? [key] : [key, custom]
}

/** A colour choice's custom colour key, if it has one. */
export function customKeyOf(key: SettingKey): SettingKey | null {
  const candidates = [key.replace(/Color$/, 'Custom'), `${key}Custom`]
  const found = candidates.find(
    (c) => c !== key && (SETTING_KEYS as readonly string[]).includes(c),
  ) as SettingKey | undefined
  return found !== undefined && settingDefinition(found).kind === 'color' ? found : null
}
