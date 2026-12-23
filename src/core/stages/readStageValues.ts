import { readKeyedValues } from '../settings/readKeyedValues'
import type { SettingKey } from '../settings/SettingKey'
import { STAGE_KEYS } from './STAGE_KEYS'

/**
 * A stage's values (flat `section.field` keys, already migrated) made valid like stored
 * settings: only stage keys are kept (look, device-cost and unknown keys are dropped).
 */
export function readStageValues(
  values: Readonly<Record<string, unknown>>,
): Partial<Record<SettingKey, unknown>> {
  return readKeyedValues(STAGE_KEYS, values)
}
