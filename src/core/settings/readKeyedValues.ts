import { coerceSetting } from './coerceSetting'
import type { SettingKey } from './SettingKey'
import { defaultValue, settingDefinition } from './settingValues'

/**
 * The values of `keys` among flat `section.field` values, each validated like a stored setting
 * (clamped, a wrong type takes the default); other keys are dropped. A look's and a stage's
 * values are read this way (milestone 11.6).
 */
export function readKeyedValues(
  keys: readonly SettingKey[],
  values: Readonly<Record<string, unknown>>,
): Partial<Record<SettingKey, unknown>> {
  const out: Partial<Record<SettingKey, unknown>> = {}
  for (const key of keys) {
    if (!(key in values)) continue
    out[key] = coerceSetting(values[key], settingDefinition(key), defaultValue(key))
  }
  return out
}
