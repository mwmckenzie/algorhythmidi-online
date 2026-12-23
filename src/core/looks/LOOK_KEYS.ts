import type { SettingKey } from '../settings/SettingKey'
import { SETTING_KEYS } from '../settings/SETTING_KEYS'
import { settingDefinition } from '../settings/settingValues'
import { GLOBAL_KEYS } from '../stages/GLOBAL_KEYS'

/**
 * The settings a look holds (brief decisions 121 and 134): every playfield sidebar setting that
 * isn't global — the highway's style, loop, lines, notes, note style, effects with bloom, pedal
 * and cages, note names. The camera, look-ahead and keyboard are the stage's; render cost is the
 * device's.
 */
export const LOOK_KEYS: readonly SettingKey[] = SETTING_KEYS.filter(
  (key) => settingDefinition(key).home.area === 'sidebar' && !GLOBAL_KEYS.has(key),
)
